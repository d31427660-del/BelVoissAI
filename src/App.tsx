import React, { useState, useEffect, Suspense, lazy } from 'react';
import { SolarProvider } from '@solar-icons/react';
import { Navbar } from './components/Navbar';
import { ScrollProgressBar } from './components/landing/ScrollProgressBar';
import { Hero } from './components/landing/Hero';
import { CallJourneyScroll } from './components/landing/CallJourneyScroll';
import { NicheScenarios } from './components/landing/NicheScenarios';
import { TelephonyIntegrations } from './components/landing/TelephonyIntegrations';
import { TurnkeyLaunchSection } from './components/landing/TurnkeyLaunchSection';
import { ValueAndPricing } from './components/landing/ValueAndPricing';
import { FaqAndPilotCta } from './components/landing/FaqAndPilotCta';
import { NicheLandingPage } from './components/landing/NicheLandingPage';
import { Footer, LegalDocType } from './components/Footer';
import { CookieConsentBanner } from './components/CookieConsentBanner';
import { getNichePageByPath, NichePageConfig } from './lib/nichePages';
import { BELARUS_BUSINESS_SPHERES } from './lib/belarusSpheres';
import {
  DEFAULT_AGENT_CONFIG,
  DEFAULT_SIP_SETTINGS,
  DEFAULT_TELEGRAM_SETTINGS,
  DEFAULT_WEBHOOK_SETTINGS,
} from './lib/mockData';
import { generateSystemPrompt, syncVoiceSipLine } from './lib/voiceEngineService';
import { adaptGreetingForVoice, ensureMandatoryGreetingNotice, isMockCompanyOrTest } from './lib/botDialogueEngine';
import {
  getIspDbStatus,
  hasSessionHint,
  ispGetMe,
  ispRecordCall,
  ispSaveAgent,
  ispSaveIntegrations,
  ispSignOut,
  IspWorkspaceBundle,
} from './lib/ispDbClient';
import { AgentConfig, CallLog, SipSettings, TelegramSettings, WebhookSettings, UserSession, BusinessNiche, VoiceId } from './types';

// Code-split heavy workspace & modal chunks so landing LCP stays ultra-fast
const DashboardLayout = lazy(() =>
  import('./components/dashboard/DashboardLayout').then((m) => ({ default: m.DashboardLayout }))
);
const VoiceTestModal = lazy(() =>
  import('./components/VoiceTestModal').then((m) => ({ default: m.VoiceTestModal }))
);
const AuthModal = lazy(() =>
  import('./components/AuthModal').then((m) => ({ default: m.AuthModal }))
);

interface CapturedUtmParams {
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  utmTerm?: string;
}

const UTM_STORAGE_KEY = 'voxi_utm_params';

function readAndPersistUtmParams(): CapturedUtmParams {
  if (typeof window === 'undefined') return {};
  try {
    const params = new URLSearchParams(window.location.search);
    const fromUrl: CapturedUtmParams = {
      utmSource: params.get('utm_source')?.trim() || undefined,
      utmMedium: params.get('utm_medium')?.trim() || undefined,
      utmCampaign: params.get('utm_campaign')?.trim() || undefined,
      utmContent: params.get('utm_content')?.trim() || undefined,
      utmTerm: params.get('utm_term')?.trim() || undefined,
    };
    const hasUrlUtm = Object.values(fromUrl).some(Boolean);
    if (hasUrlUtm) {
      sessionStorage.setItem(UTM_STORAGE_KEY, JSON.stringify(fromUrl));
      return fromUrl;
    }
    const raw = sessionStorage.getItem(UTM_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed as CapturedUtmParams;
    }
  } catch {
    // ignore storage errors
  }
  return {};
}

function resolveInitialSphere(
  activeNichePage: NichePageConfig | null,
  voiceSelection: { niche: BusinessNiche; voice: VoiceId } | null
): string | undefined {
  if (activeNichePage) {
    const exactMatch = BELARUS_BUSINESS_SPHERES.find(
      (s) => s.label.toLowerCase() === activeNichePage.shortLabel.toLowerCase()
    );
    if (exactMatch) return exactMatch.label;
    const nicheMatch = BELARUS_BUSINESS_SPHERES.find((s) => s.niche === activeNichePage.niche);
    return nicheMatch?.label || activeNichePage.shortLabel;
  }
  if (voiceSelection && voiceSelection.niche !== 'custom') {
    const nicheMatch = BELARUS_BUSINESS_SPHERES.find((s) => s.niche === voiceSelection.niche);
    return nicheMatch?.label;
  }
  return undefined;
}
const AdminPanel = lazy(() =>
  import('./components/admin/AdminPanel').then((m) => ({ default: m.AdminPanel }))
);

function getInitialViewFromLocation(): 'landing' | 'niche' | 'dashboard' | 'admin' | 'not_found' {
  if (typeof window === 'undefined') return 'landing';
  const rawPath = window.location.pathname.toLowerCase();
  const normalizedPath = rawPath.length > 1 ? rawPath.replace(/\/+$/, '') : rawPath;
  if (normalizedPath.startsWith('/admin') || window.location.hash === '#admin') {
    return 'admin';
  }
  if (
    normalizedPath.startsWith('/dashboard') ||
    normalizedPath === '/cabinet' ||
    window.location.hash === '#dashboard'
  ) {
    return 'dashboard';
  }
  if (getNichePageByPath(normalizedPath)) {
    return 'niche';
  }
  if (['/', '/index.html', '/privacy', '/offer', '/sla', '/login', '/register'].includes(normalizedPath)) {
    return 'landing';
  }
  return 'not_found';
}

function getInitialNichePageFromLocation(): NichePageConfig | null {
  if (typeof window === 'undefined') return null;
  return getNichePageByPath(window.location.pathname);
}

function getInitialAuthModeFromLocation(): 'signin' | 'signup' | null {
  if (typeof window === 'undefined') return null;
  const raw = window.location.pathname.toLowerCase();
  const p = raw.length > 1 ? raw.replace(/\/+$/, '') : raw;
  if (p === '/login') return 'signin';
  if (p === '/register') return 'signup';
  return null;
}

function getInitialLegalDocFromLocation(): LegalDocType | null {
  if (typeof window === 'undefined') return null;
  const raw = window.location.pathname.toLowerCase();
  const p = raw.length > 1 ? raw.replace(/\/+$/, '') : raw;
  if (p === '/privacy') return 'privacy';
  if (p === '/offer') return 'offer';
  if (p === '/sla') return 'sla';
  return null;
}

// Обязательное уведомление о записи разговора (закон РБ) — гарантируем и для ассистента из БД
function withMandatoryNotice(a: AgentConfig): AgentConfig {
  return { ...a, firstMessage: ensureMandatoryGreetingNotice(a.firstMessage || '') };
}

export function App() {
  const [currentView, setCurrentView] = useState<'landing' | 'niche' | 'dashboard' | 'admin' | 'not_found'>(getInitialViewFromLocation);
  const [activeNichePage, setActiveNichePage] = useState<NichePageConfig | null>(getInitialNichePageFromLocation);

  const navigateToRoute = (path: string) => {
    const nicheMatch = getNichePageByPath(path);
    setExternalLegalDoc(null);
    if (nicheMatch) {
      setActiveNichePage(nicheMatch);
      setCurrentView('niche');
      if (typeof window !== 'undefined') {
        window.history.pushState({ view: 'niche', slug: nicheMatch.slug }, '', nicheMatch.slug);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return;
    }
    setActiveNichePage(null);
    setCurrentView('landing');
    if (typeof window !== 'undefined') {
      window.history.pushState({ view: 'landing' }, '', '/');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  useEffect(() => {
    const handleHash = () => {
      const h = window.location.hash;
      if (h === '#admin') setCurrentView('admin');
      else if (h === '#dashboard') setCurrentView('dashboard');
      else if (!h && window.location.pathname === '/') setCurrentView('landing');
    };
    window.addEventListener('hashchange', handleHash);
    return () => window.removeEventListener('hashchange', handleHash);
  }, []);
  const initialRouteAuthMode = getInitialAuthModeFromLocation();
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(() => Boolean(initialRouteAuthMode));
  const [authModalInitialMode, setAuthModalInitialMode] = useState<'signin' | 'signup'>(
    () => initialRouteAuthMode || 'signin'
  );
  const [isVoiceTestModalOpen, setIsVoiceTestModalOpen] = useState(false);
  const [hasTriedVoiceDemo, setHasTriedVoiceDemo] = useState(false);
  const [capturedUtm] = useState<CapturedUtmParams>(() => readAndPersistUtmParams());
  const [pendingPackageId, setPendingPackageId] = useState<'pack_300' | 'pack_1000' | null>(null);
  const [pendingVoiceTestSelection, setPendingVoiceTestSelection] = useState<{
    niche: BusinessNiche;
    voice: VoiceId;
  } | null>(null);
  const [externalLegalDoc, setExternalLegalDoc] = useState<LegalDocType | null>(getInitialLegalDocFromLocation);
  const [cookieSettingsTrigger, setCookieSettingsTrigger] = useState<number>(0);
  const [paymentToast, setPaymentToast] = useState<string | null>(null);
  const [resetLinkData, setResetLinkData] = useState<{ token: string; email: string } | null>(() => {
    if (typeof window === 'undefined') return null;
    const p = new URLSearchParams(window.location.search);
    const token = p.get('reset_token') || '';
    const email = p.get('email') || '';
    return token ? { token, email } : null;
  });
  const [isRestoringSession, setIsRestoringSession] = useState<boolean>(() => {
    return hasSessionHint();
  });

  // Единственный источник правды — сервер (MySQL). Сессия — HttpOnly-cookie; ничего не кэшируется в localStorage.
  const [user, setUser] = useState<UserSession | null>(null);

  const [agent, setAgent] = useState<AgentConfig>(() => {
    const def = { ...DEFAULT_AGENT_CONFIG };
    def.systemPrompt = generateSystemPrompt(def);
    return def;
  });

  // Журнал звонков: реальные звонки из БД + тестовые звонки текущей вкладки (в памяти)
  const [callLogs, setCallLogs] = useState<CallLog[]>([]);
  const [sipSettings, setSipSettings] = useState<SipSettings>(DEFAULT_SIP_SETTINGS);
  const [telegramSettings, setTelegramSettings] = useState<TelegramSettings>(DEFAULT_TELEGRAM_SETTINGS);
  const [webhookSettings, setWebhookSettings] = useState<WebhookSettings>(DEFAULT_WEBHOOK_SETTINGS);

  // Track when user has already opened the interactive voice demo
  useEffect(() => {
    if (isVoiceTestModalOpen) {
      setHasTriedVoiceDemo(true);
    }
  }, [isVoiceTestModalOpen]);

  // Open AuthModal automatically if user clicked a password-reset link from email
  useEffect(() => {
    if (resetLinkData) {
      setIsAuthModalOpen(true);
    }
  }, [resetLinkData]);

  // Restore real session: ISPmanager MySQL (/api/db)
  useEffect(() => {
    let cancelled = false;

    if (!hasSessionHint()) {
      setIsRestoringSession(false);
      return () => {
        cancelled = true;
      };
    }

    (async () => {
      try {
        const ispStatus = await getIspDbStatus();
        if (cancelled) return;

        if (ispStatus.available && ispStatus.configured && ispStatus.connected) {
          const bundle = await ispGetMe();
          if (!cancelled && bundle) {
            setUser(bundle.user);
            if (bundle.agent) {
              const cleaned = { ...bundle.agent };
              const wasDemoCompany = isMockCompanyOrTest(cleaned.companyName);
              if (wasDemoCompany) {
                cleaned.companyName = bundle.user?.companyName && !isMockCompanyOrTest(bundle.user.companyName) ? bundle.user.companyName : '';
                if (cleaned.phone === '+375 (29) 112-44-55' || cleaned.phone === '+375 (29) 700-11-22') {
                  cleaned.phone = '';
                }
                if (cleaned.address && cleaned.address.includes('Сурганова')) {
                  cleaned.address = '';
                }
                if (cleaned.pricingAndServices && cleaned.pricingAndServices.includes('категории "B"')) {
                  cleaned.pricingAndServices = '';
                }
              }
              cleaned.name = `${cleaned.voice === 'maxim' ? 'Максим' : 'Анна'} — ${cleaned.companyName || 'Голосовой ассистент'}`;
              if (bundle.user?.billing?.billingStatus === 'suspended') {
                cleaned.isActive = false;
              }
              if (!cleaned.systemPrompt?.trim() || wasDemoCompany) {
                cleaned.systemPrompt = generateSystemPrompt(cleaned);
              }
              setAgent(withMandatoryNotice(cleaned));
            } else if (bundle.user?.companyName && !isMockCompanyOrTest(bundle.user.companyName)) {
              setAgent((prev) => {
                const voiceLabel = prev.voice === 'maxim' ? 'Максим' : 'Анна';
                const updated = {
                  ...prev,
                  companyName: bundle.user.companyName,
                  name: `${voiceLabel} — ${bundle.user.companyName}`,
                  isActive: bundle.user?.billing?.billingStatus === 'suspended' ? false : prev.isActive,
                };
                updated.systemPrompt = generateSystemPrompt(updated);
                return updated;
              });
            } else if (bundle.user?.billing?.billingStatus === 'suspended') {
              setAgent((prev) => ({ ...prev, isActive: false }));
            }
            if (bundle.sipSettings) setSipSettings(bundle.sipSettings);
            if (bundle.telegramSettings) setTelegramSettings(bundle.telegramSettings);
            if (bundle.webhookSettings) setWebhookSettings(bundle.webhookSettings);
            setCallLogs(bundle.callLogs);
          }
        }
      } catch {
        // Fallback to offline / sandbox session
      } finally {
        if (!cancelled) {
          setIsRestoringSession(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // Handle bePaid return query params (?payment=success&minutes=...)
  useEffect(() => {
    if (isRestoringSession) return;
    const params = new URLSearchParams(window.location.search);
    const paymentStatus = params.get('payment');
    if (!paymentStatus) return;

    const pollTimers: number[] = [];
    if (paymentStatus === 'success') {
      // Баланс начисляет ТОЛЬКО серверный вебхук bePaid; перечитываем состояние сразу и с задержками (2с, 5с, 10с)
      setPaymentToast('Оплата принята. Обновляем баланс после подтверждения банком…');
      const refreshAfterPayment = () => {
        ispGetMe().then((bundle) => {
          if (bundle) {
            setUser(bundle.user);
            if (bundle.agent) {
              setAgent((prev) => ({
                ...prev,
                isActive: bundle.user.billing?.billingStatus === 'suspended' ? false : bundle.agent!.isActive,
              }));
            }
            setCurrentView('dashboard');
          }
        }).catch(() => {});
      };
      refreshAfterPayment();
      [2500, 5500, 10000].forEach((delay) => {
        pollTimers.push(window.setTimeout(refreshAfterPayment, delay));
      });
      if (user) setCurrentView('dashboard');
      import('canvas-confetti').then(({ default: confetti }) => {
        confetti({ particleCount: 70, spread: 80, origin: { y: 0.6 } });
      }).catch(() => {});
    } else if (paymentStatus === 'cancelled') {
      setPaymentToast('Оплата отменена. Вы можете повторить попытку в любой момент в разделе «Счёт и оплата».');
    } else if (paymentStatus === 'declined' || paymentStatus === 'failed') {
      setPaymentToast('Платёж отклонён банком. Вы можете повторить попытку в кабинете.');
    } else if (paymentStatus === 'unconfigured') {
      setPaymentToast('Платёжный шлюз bePaid временно недоступен. Пожалуйста, свяжитесь с поддержкой Voxi.by в Telegram.');
    }

    const cleanUrl = window.location.pathname;
    window.history.replaceState({}, '', cleanUrl);
    const timer = setTimeout(() => setPaymentToast(null), 7000);
    return () => {
      clearTimeout(timer);
      pollTimers.forEach((id) => clearTimeout(id));
    };
  }, [user, isRestoringSession]);

  // Sync URL path & document title for SPA navigation & browser Back button
  useEffect(() => {
    if (isRestoringSession) return;
    if (currentView === 'dashboard' && !user) {
      setCurrentView('landing');
      setIsAuthModalOpen(true);
      return;
    }

    let pageTitle = 'Voxi.by — Голосовой ИИ-администратор для бизнеса в Беларуси';
    if (currentView === 'not_found') {
      pageTitle = 'Страница не найдена (404) — Voxi.by';
    } else if (currentView === 'admin') {
      pageTitle = 'Мастер-панель администратора — Voxi.by';
    } else if (currentView === 'dashboard') {
      pageTitle = `Личный кабинет — ${user?.companyName || 'Voxi.by'}`;
    } else if (currentView === 'niche' && activeNichePage) {
      pageTitle = activeNichePage.title;
    } else if (externalLegalDoc === 'offer') {
      pageTitle = 'Публичный договор (оферта) — Voxi.by';
    } else if (externalLegalDoc === 'privacy') {
      pageTitle = 'Политика конфиденциальности (Закон РБ № 99-З) — Voxi.by';
    } else if (externalLegalDoc === 'sla') {
      pageTitle = 'Регламент доступности и отказоустойчивости (SLA) — Voxi.by';
    }
    document.title = pageTitle;

    if (currentView === 'not_found' || currentView === 'niche') {
      return;
    }

    if (currentView === 'admin') {
      if (window.location.hash !== '#admin' && !window.location.pathname.startsWith('/admin')) {
        window.history.pushState({ view: 'admin' }, '', '/#admin');
      }
      return;
    }

    const targetPath = currentView === 'dashboard' ? '/dashboard' : '/';
    if (
      window.location.pathname !== targetPath &&
      !['/privacy', '/offer', '/sla'].includes(window.location.pathname.toLowerCase())
    ) {
      window.history.pushState({ view: currentView }, '', targetPath);
    }
  }, [currentView, activeNichePage, user, externalLegalDoc, isRestoringSession]);

  useEffect(() => {
    const onPopState = () => {
      const nextDoc = getInitialLegalDocFromLocation();
      setExternalLegalDoc(nextDoc);
      const nextNiche = getInitialNichePageFromLocation();
      setActiveNichePage(nextNiche);
      const nextView = getInitialViewFromLocation();
      if (nextView === 'admin') {
        setCurrentView('admin');
      } else if (nextView === 'dashboard' && user) {
        setCurrentView('dashboard');
      } else if (nextView === 'niche' && nextNiche) {
        setCurrentView('niche');
      } else if (nextView === 'not_found') {
        setCurrentView('not_found');
      } else {
        setCurrentView('landing');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [user]);

  const buildAgentForNicheAndVoice = (base: AgentConfig, niche: BusinessNiche, voiceOverride?: VoiceId): AgentConfig => {
    const nextVoice = voiceOverride || base.voice;
    const voiceName = nextVoice === 'maxim' ? 'Максим' : 'Анна';
    const effectiveCompany = (!isMockCompanyOrTest(user?.companyName) ? user?.companyName : '') ||
                             (!isMockCompanyOrTest(base.companyName) ? base.companyName : '') || '';
    const wasDemoBase = isMockCompanyOrTest(base.companyName);
    const updatedAgent: AgentConfig = {
      ...base,
      niche,
      voice: nextVoice,
      name: `${voiceName} — ${effectiveCompany || 'Голосовой ассистент'}`,
      companyName: effectiveCompany,
      city: base.city || 'Минск',
      address: wasDemoBase && base.address?.includes('Сурганова') ? '' : (base.address || ''),
      phone: wasDemoBase && (base.phone === '+375 (29) 112-44-55' || base.phone === '+375 (29) 700-11-22') ? '' : (base.phone || ''),
      workingHours: base.workingHours || 'Пн-Пт: 09:00 - 19:00',
      pricingAndServices: wasDemoBase && base.pricingAndServices?.includes('категории "B"') ? '' : (base.pricingAndServices || ''),
      knowledgeBase: wasDemoBase && base.knowledgeBase?.includes('Volkswagen Polo') ? '' : (base.knowledgeBase || ''),
      firstMessage: adaptGreetingForVoice(
        base.firstMessage || `Здравствуйте! Вас приветствует компания, голосовой ИИ-ассистент ${voiceName}. Разговор записывается в целях контроля качества. Чтобы переключиться на менеджера, скажите «соедините с менеджером». Чем могу вам помочь?`,
        nextVoice,
        effectiveCompany,
        effectiveCompany
      ),
    };
    updatedAgent.systemPrompt = generateSystemPrompt(updatedAgent);
    return updatedAgent;
  };

  const handleRecordCompletedCall = (newLog: CallLog) => {
    setCallLogs((prev) => {
      if (prev.some((c) => c.id === newLog.id)) return prev;
      return [newLog, ...prev];
    });
    if (user) {
      ispRecordCall(newLog)
        .then((freshUser) => {
          if (freshUser) {
            setUser(freshUser);
            if (freshUser.billing?.billingStatus === 'suspended') {
              setAgent((prev) => ({ ...prev, isActive: false }));
            }
          }
        })
        .catch(() => {});
    }

    // Автоматическая отправка лида в CRM / 1C / Make по внешнему Webhook (только для боевых звонков, не тестовых)
    const isTestCall = Boolean(newLog.isTest || newLog.id.startsWith('call-live-') || newLog.id.startsWith('test-'));
    if (!isTestCall && webhookSettings?.isEnabled && webhookSettings?.webhookUrl?.trim()) {
      fetch('/api/dispatch-webhook', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          webhookUrl: webhookSettings.webhookUrl.trim(),
          secretKey: webhookSettings.secretKey?.trim(),
          sendFormat: webhookSettings.sendFormat || 'json_standard',
          isTest: isTestCall,
          lead: {
            clientName: newLog.callerName,
            phone: newLog.callerNumber,
            service: newLog.capturedData?.service || newLog.summary,
            preferredDate: newLog.capturedData?.preferredDate,
            dealValueByn: newLog.dealValueByn,
            summary: newLog.summary,
            timestamp: newLog.timestamp,
            transcript: newLog.transcript,
            urgency: newLog.capturedData?.urgency
          }
        })
      }).catch(() => {});
    }
  };

  const openAuthModal = (
    mode: 'signin' | 'signup' = 'signup',
    pkgId: 'pack_300' | 'pack_1000' | null = null
  ) => {
    setPendingPackageId(pkgId);
    setAuthModalInitialMode(mode);
    setIsAuthModalOpen(true);
  };

  const handleLogout = async () => {
    await ispSignOut();
    setUser(null);
    const freshAgent: AgentConfig = { ...DEFAULT_AGENT_CONFIG };
    freshAgent.systemPrompt = generateSystemPrompt(freshAgent);
    setAgent(freshAgent);
    setCallLogs([]);
    setSipSettings({ ...DEFAULT_SIP_SETTINGS });
    setTelegramSettings({ ...DEFAULT_TELEGRAM_SETTINGS });
    setWebhookSettings({ ...DEFAULT_WEBHOOK_SETTINGS });
    setPaymentToast(null);
    setPendingPackageId(null);
    setPendingVoiceTestSelection(null);
    setCurrentView('landing');
  };

  return (
    <SolarProvider color="currentColor" size={18} strokeWidth={1.6} secondaryColor="currentColor" secondaryOpacity={0.35}>
    <div className="min-h-screen bg-[#ffffff] text-[#000000] flex flex-col font-sans selection:bg-[#000000] selection:text-[#ffffff]">
      
      {/* Accessible Skip Link for Keyboard Users */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:px-4 focus:py-2 focus:rounded-full focus:bg-[#2563eb] focus:text-white focus:text-xs focus:font-semibold focus:shadow-lg"
      >
        Перейти к основному содержимому
      </a>

      {/* Payment Return Banner */}
      {paymentToast && (
        <div
          role="status"
          className="fixed top-20 right-5 z-[60] max-w-sm rounded-2xl bg-[#1d1d1f] text-white px-5 py-3.5 text-xs font-medium shadow-2xl flex items-center justify-between gap-3"
        >
          <span>{paymentToast}</span>
          <button
            type="button"
            aria-label="Скрыть уведомление"
            onClick={() => setPaymentToast(null)}
            className="text-slate-400 hover:text-white font-bold"
          >
            ✕
          </button>
        </div>
      )}

      {/* Scroll Progress Hairline & Navbar - on landing and niche SEO pages */}
      {(currentView === 'landing' || currentView === 'niche') && (
        <>
          <ScrollProgressBar />
          <Navbar
            currentView="landing"
            setCurrentView={(next) => {
              if (next === 'landing') {
                navigateToRoute('/');
              } else {
                setCurrentView(next);
              }
            }}
            user={user}
            onOpenAuth={(mode = 'signin') => openAuthModal(mode, null)}
            onLogout={handleLogout}
            onOpenVoiceTest={() => setIsVoiceTestModalOpen(true)}
          />
        </>
      )}

      {/* Main Landmark */}
      <main id="main-content" className="flex-1">
        {currentView === 'niche' && activeNichePage ? (
          <NicheLandingPage
            page={activeNichePage}
            onBackHome={() => navigateToRoute('/')}
            onNavigateRoute={navigateToRoute}
            onOpenAuth={() => {
              if (user) setCurrentView('dashboard');
              else openAuthModal('signup', null);
            }}
            onTestNiche={(niche) => {
              setAgent((prev) => buildAgentForNicheAndVoice(prev, niche));
              setIsVoiceTestModalOpen(true);
            }}
          />
        ) : currentView === 'landing' ? (
          <div className="relative overflow-x-clip w-full bg-white text-black">
            <Hero
              onOpenVoiceTest={() => setIsVoiceTestModalOpen(true)}
              onOpenAuth={() => {
                if (user) setCurrentView('dashboard');
                else openAuthModal('signup', null);
              }}
            />

            <TelephonyIntegrations />

            <CallJourneyScroll
              onOpenAuth={() => {
                if (user) setCurrentView('dashboard');
                else openAuthModal('signup', null);
              }}
            />

            <NicheScenarios
              onTestNiche={(niche) => {
                setAgent((prev) => buildAgentForNicheAndVoice(prev, niche));
                setIsVoiceTestModalOpen(true);
              }}
              onOpenAuth={() => {
                if (user) setCurrentView('dashboard');
                else openAuthModal('signup', null);
              }}
              onNavigateRoute={navigateToRoute}
            />

            <TurnkeyLaunchSection
              onOpenAuth={() => {
                if (user) setCurrentView('dashboard');
                else openAuthModal('signup', null);
              }}
            />

            <ValueAndPricing
              onOpenAuth={() => {
                if (user) {
                  setPendingPackageId(null);
                  setCurrentView('dashboard');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                } else {
                  openAuthModal('signup', null);
                }
              }}
            />

            <FaqAndPilotCta
              onOpenAuth={() => {
                if (user) setCurrentView('dashboard');
                else openAuthModal('signup', null);
              }}
              onOpenVoiceTest={() => setIsVoiceTestModalOpen(true)}
            />
          </div>
        ) : currentView === 'not_found' ? (
          <div className="min-h-[80vh] flex flex-col items-center justify-center px-6 py-24 text-center bg-white">
            <span className="inline-flex items-center px-3 py-1 rounded-full bg-black/[0.06] text-xs font-mono font-semibold text-black mb-4">
              404
            </span>
            <h1 className="text-3xl sm:text-4xl font-semibold text-slate-950 tracking-tight mb-3">
              Страница не найдена
            </h1>
            <p className="text-sm text-slate-600 max-w-md mb-8 leading-relaxed">
              Похоже, адрес введён с опечаткой или страница была перемещена. Вернитесь на главную страницу Voxi.by.
            </p>
            <button
              type="button"
              onClick={() => {
                setCurrentView('landing');
                window.history.pushState({ view: 'landing' }, '', '/');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="px-6 py-3 rounded-full bg-slate-950 hover:bg-slate-800 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              Перейти на главную
            </button>
          </div>
        ) : currentView === 'admin' ? (
          <Suspense
            fallback={
              <div className="min-h-screen bg-[#F5F5F5] flex items-center justify-center text-[#525252] text-sm">
                Загрузка панели управления Voxi.by...
              </div>
            }
          >
            <AdminPanel
              onExitToLanding={() => {
                setCurrentView('landing');
                window.location.hash = '';
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          </Suspense>
        ) : (
          user && (
            <Suspense
              fallback={
                <div className="min-h-screen flex items-center justify-center bg-slate-50 text-xs text-slate-600 font-medium">
                  Загрузка личного кабинета Voxi.by...
                </div>
              }
            >
              <DashboardLayout
                user={user}
                onUserUpdated={setUser}
                agent={agent}
                onSaveAgent={async (updatedAgent) => {
                  const wasDefaultPrompt =
                    !agent.systemPrompt?.trim() ||
                    agent.systemPrompt.trim() === generateSystemPrompt(agent).trim();
                  const didCallerChangePrompt =
                    updatedAgent.systemPrompt?.trim() !== agent.systemPrompt?.trim();
                  const resolvedPrompt =
                    didCallerChangePrompt && updatedAgent.systemPrompt?.trim()
                      ? updatedAgent.systemPrompt.trim()
                      : wasDefaultPrompt
                      ? generateSystemPrompt(updatedAgent)
                      : updatedAgent.systemPrompt!.trim();
                  const agentWithPrompt: AgentConfig = {
                    ...updatedAgent,
                    systemPrompt: resolvedPrompt,
                  };
                  await ispSaveAgent(agentWithPrompt);
                  setAgent(agentWithPrompt);
                  if (agentWithPrompt.companyName && agentWithPrompt.companyName !== user.companyName) {
                    setUser(prev => prev ? { ...prev, companyName: agentWithPrompt.companyName } : prev);
                  }
                  // Фоновая синхронизация SIP-линии в Voximplant.ru (если заданы ключи администратора)
                  if (agentWithPrompt.companyName?.trim()) {
                    syncVoiceSipLine(agentWithPrompt, sipSettings)
                      .then((res) => {
                        if (res.success && res.sipRegistrationId && res.sipRegistrationId !== agentWithPrompt.sipRegistrationId) {
                          setAgent((prev) => ({ ...prev, sipRegistrationId: res.sipRegistrationId }));
                        }
                      })
                      .catch(() => {});
                  }
                }}
                sipSettings={sipSettings}
                onSaveSip={async (nextSip) => {
                  await ispSaveIntegrations({ sipSettings: nextSip });
                  setSipSettings(nextSip);
                }}
                telegramSettings={telegramSettings}
                onSaveTelegram={async (nextTg) => {
                  await ispSaveIntegrations({ telegramSettings: nextTg });
                  setTelegramSettings(nextTg);
                }}
                webhookSettings={webhookSettings}
                onSaveWebhook={async (nextWh) => {
                  await ispSaveIntegrations({ webhookSettings: nextWh });
                  setWebhookSettings(nextWh);
                }}
                callLogs={callLogs}
                onCallCompleted={handleRecordCompletedCall}
                onOpenVoiceTest={() => setIsVoiceTestModalOpen(true)}
                onToggleAgentState={(nextActive) => {
                  setAgent((prev) => ({ ...prev, isActive: nextActive }));
                }}
                onExitToLanding={() => {
                  setCurrentView('landing');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onLogout={handleLogout}
              />
            </Suspense>
          )
        )}
      </main>

      {/* Footer - always mounted on landing, niche pages, or when legal doc modal is requested */}
      {(currentView === 'landing' || currentView === 'niche' || externalLegalDoc) && (
        <Footer
          onNavigateRoute={navigateToRoute}
          externalDocModal={externalLegalDoc}
          onCloseExternalDocModal={() => {
            setExternalLegalDoc(null);
            if (['/privacy', '/offer', '/sla'].includes(window.location.pathname.toLowerCase())) {
              window.history.pushState({}, '', '/');
            }
          }}
          onOpenCookieSettings={() => setCookieSettingsTrigger((n) => n + 1)}
          onOpenAuth={() => {
            if (user) setCurrentView('dashboard');
            else openAuthModal('signup', null);
          }}
          onNavigateSection={(sectionId) => {
            const el = document.getElementById(sectionId);
            if (el) el.scrollIntoView({ behavior: 'smooth' });
          }}
        />
      )}

      {/* Cookie Consent Banner (Law of RB No. 99-Z) */}
      <CookieConsentBanner
        onOpenPrivacyPolicy={() => setExternalLegalDoc('privacy')}
        forceOpenTrigger={cookieSettingsTrigger}
      />

      {/* Lazy Modals */}
      {isAuthModalOpen && (
        <Suspense fallback={null}>
          <AuthModal
            isOpen={isAuthModalOpen}
            initialMode={authModalInitialMode}
            initialResetEmail={resetLinkData?.email}
            initialResetToken={resetLinkData?.token}
            hasTriedVoiceDemo={hasTriedVoiceDemo}
            onOpenVoiceTest={() => setIsVoiceTestModalOpen(true)}
            leadContext={{
              sourcePage: typeof window !== 'undefined' ? window.location.pathname : '/',
              sourceNiche: activeNichePage?.shortLabel,
              initialSphere: resolveInitialSphere(activeNichePage, pendingVoiceTestSelection),
              voiceTestNiche: pendingVoiceTestSelection?.niche,
              voiceTestVoice: pendingVoiceTestSelection?.voice,
              ...capturedUtm,
            }}
            onClose={(reason) => {
              setIsAuthModalOpen(false);
              if (reason !== 'authenticated') {
                setPendingPackageId(null);
              }
              if (resetLinkData) {
                setResetLinkData(null);
                window.history.replaceState({}, '', window.location.pathname);
              }
            }}
            onOpenLegalDoc={(doc) => setExternalLegalDoc(doc)}
            onLoginSuccess={(loggedInUser, workspace?: Partial<IspWorkspaceBundle>) => {
              if (resetLinkData) {
                setResetLinkData(null);
                window.history.replaceState({}, '', window.location.pathname);
              }

              // Тестовые звонки, сделанные до входа (в памяти вкладки), сохраняем в аккаунт
              const liveTestLogs = callLogs.filter((c) => c.id.startsWith('call-live-'));
              const dbLogs = Array.isArray(workspace?.callLogs) ? workspace!.callLogs! : [];
              const dbIds = new Set(dbLogs.map((c) => c.id));
              const unsavedLive = liveTestLogs.filter((c) => !dbIds.has(c.id));
              setCallLogs([...unsavedLive, ...dbLogs]);
              unsavedLive.forEach((l) => ispRecordCall(l).catch(() => {}));

              if (workspace?.sipSettings) setSipSettings(workspace.sipSettings);
              if (workspace?.telegramSettings) setTelegramSettings(workspace.telegramSettings);
              if (workspace?.webhookSettings) setWebhookSettings(workspace.webhookSettings);

              if (pendingVoiceTestSelection) {
                // Выбор ниши/голоса из тестового звонка применяется к ассистенту нового/текущего аккаунта
                const updated = buildAgentForNicheAndVoice(
                  workspace?.agent || agent,
                  pendingVoiceTestSelection.niche,
                  pendingVoiceTestSelection.voice
                );
                if (loggedInUser.companyName) updated.companyName = loggedInUser.companyName;
                updated.systemPrompt = generateSystemPrompt(updated);
                setAgent(updated);
                setUser(loggedInUser);
                setPendingVoiceTestSelection(null);
              } else if (workspace?.agent) {
                setAgent(withMandatoryNotice(workspace.agent));
                setUser(loggedInUser);
              } else {
                setUser(loggedInUser);
                if (loggedInUser.companyName && loggedInUser.companyName !== agent.companyName) {
                  const voiceLabel = agent.voice === 'maxim' ? 'Максим' : 'Анна';
                  const wasDemoBase = isMockCompanyOrTest(agent.companyName);
                  const cleanCompany = loggedInUser.companyName;
                  const updated: AgentConfig = {
                    ...agent,
                    niche: wasDemoBase ? 'custom' : agent.niche,
                    companyName: cleanCompany,
                    name: `${voiceLabel} — ${cleanCompany}`,
                    address: wasDemoBase && agent.address?.includes('Сурганова') ? '' : (agent.address || ''),
                    phone:
                      wasDemoBase && (agent.phone === '+375 (29) 112-44-55' || agent.phone === '+375 (29) 700-11-22')
                        ? ''
                        : (agent.phone || ''),
                    pricingAndServices:
                      wasDemoBase && agent.pricingAndServices?.includes('категории "B"')
                        ? ''
                        : (agent.pricingAndServices || ''),
                    knowledgeBase:
                      wasDemoBase && agent.knowledgeBase?.includes('Volkswagen Polo')
                        ? ''
                        : (agent.knowledgeBase || ''),
                    firstMessage: adaptGreetingForVoice(
                      wasDemoBase
                        ? `Здравствуйте! Вас приветствует компания «${cleanCompany}», голосовой ИИ-ассистент ${voiceLabel}. Разговор записывается в целях контроля качества. Чтобы переключиться на менеджера, скажите «соедините с менеджером». Чем могу вам помочь?`
                        : agent.firstMessage,
                      agent.voice,
                      cleanCompany,
                      agent.companyName
                    ),
                  };
                  updated.systemPrompt = generateSystemPrompt(updated);
                  setAgent(updated);
                }
              }

              setCurrentView('dashboard');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        </Suspense>
      )}


      {isVoiceTestModalOpen && (
        <Suspense fallback={null}>
          <VoiceTestModal
            isOpen={isVoiceTestModalOpen}
            initialNiche={agent.niche}
            initialVoice={agent.voice}
            userAgent={user ? agent : undefined}
            onClose={() => setIsVoiceTestModalOpen(false)}
            onCallCompleted={handleRecordCompletedCall}
            onProceedToDashboard={(selectedNiche, selectedVoice) => {
              const updated = buildAgentForNicheAndVoice(agent, selectedNiche, selectedVoice);
              setAgent(updated);

              if (!user) {
                setPendingVoiceTestSelection({ niche: selectedNiche, voice: selectedVoice });
                openAuthModal('signup', null);
              } else {
                setCurrentView('dashboard');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }
            }}
          />
        </Suspense>
      )}

    </div>
    </SolarProvider>
  );
}
export default App;
