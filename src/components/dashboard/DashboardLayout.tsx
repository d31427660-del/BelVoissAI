import React, { useState, useEffect, useRef } from 'react';
import {
  Widget5Icon as LayoutDashboard,
  CpuBoltIcon as Bot,
  PhoneCallingRoundedIcon as PhoneCall,
  ChecklistIcon,
  SoundwaveCircleIcon as Radio,
  ArrowLeftIcon as ArrowLeft,
  Logout2Icon as LogOut,
  QuestionCircleIcon as HelpCircle,
  CheckCircleIcon as CheckCircle2,
  HamburgerMenuIcon as Menu,
  CloseCircleIcon as X,
  WalletMoneyIcon as Wallet
} from '@solar-icons/react/bold-duotone';
import { AgentConfig, CallLog, SipSettings, TelegramSettings, WebhookSettings, UserSession } from '../../types';
import { SimpleOverviewTab } from './SimpleOverviewTab';
import { SimpleAgentTab } from './SimpleAgentTab';
import { LeadsTab } from './LeadsTab';
import { PhoneTab } from './PhoneTab';
import { BillingTab } from './BillingTab';
import { GuideModal } from './GuideModal';
import { LiveBotTester } from './LiveBotTester';
import { VOXI_CONTACTS, TelegramIcon, WhatsAppIcon } from '../../lib/contacts';

interface DashboardLayoutProps {
  user: UserSession;
  onUserUpdated?: (user: UserSession) => void;
  agent: AgentConfig;
  onSaveAgent: (agent: AgentConfig) => Promise<void> | void;
  sipSettings: SipSettings;
  onSaveSip: (settings: SipSettings) => Promise<void> | void;
  telegramSettings: TelegramSettings;
  onSaveTelegram: (settings: TelegramSettings) => Promise<void> | void;
  webhookSettings: WebhookSettings;
  onSaveWebhook: (settings: WebhookSettings) => Promise<void> | void;
  vapiApiKey: string;
  onSaveVapiApiKey: (key: string) => void;
  callLogs: CallLog[];
  onCallCompleted?: (log: CallLog) => void;
  onOpenVoiceTest: () => void;
  initialSelectedPackage?: 'pack_300' | 'pack_1000' | null;
  onInitialPackageConsumed?: () => void;
  onExitToLanding?: () => void;
  onLogout?: () => void;
}

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({
  user,
  onUserUpdated,
  agent,
  onSaveAgent,
  sipSettings,
  onSaveSip,
  telegramSettings,
  onSaveTelegram,
  webhookSettings,
  onSaveWebhook,
  callLogs,
  onCallCompleted,
  initialSelectedPackage,
  onInitialPackageConsumed,
  onExitToLanding,
  onLogout
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'agent' | 'leads' | 'phone' | 'billing'>(
    initialSelectedPackage ? 'billing' : 'overview'
  );
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [isLiveTesterOpen, setIsLiveTesterOpen] = useState(false);
  const [saveToast, setSaveToast] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Preserve unsaved agent edits across tabs and feed live draft into unified voice tester
  const [draftAgent, setDraftAgent] = useState<AgentConfig | null>(null);
  const [isAgentDirty, setIsAgentDirty] = useState(false);

  const testerDialogRef = useRef<HTMLDialogElement>(null);
  const mobileMenuOpenBtnRef = useRef<HTMLButtonElement>(null);
  const mobileMenuCloseBtnRef = useRef<HTMLButtonElement>(null);
  const pressedOutsideTesterRef = useRef(false);

  const closeMobileDrawer = (restoreFocus = false) => {
    setIsMobileMenuOpen(false);
    if (restoreFocus) {
      window.requestAnimationFrame(() => {
        mobileMenuOpenBtnRef.current?.focus({ preventScroll: true });
      });
    }
  };

  // Handle Escape key & initial focus for mobile drawer (Modern Web Guidance: navigation-drawer)
  useEffect(() => {
    if (!isMobileMenuOpen) return;
    mobileMenuCloseBtnRef.current?.focus({ preventScroll: true });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        closeMobileDrawer(true);
      }
    };
    const mq = window.matchMedia('(min-width: 1024px)');
    const handleViewportChange = (e: MediaQueryListEvent) => {
      if (e.matches) setIsMobileMenuOpen(false);
    };

    document.addEventListener('keydown', handleKeyDown);
    mq.addEventListener('change', handleViewportChange);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      mq.removeEventListener('change', handleViewportChange);
    };
  }, [isMobileMenuOpen]);

  useEffect(() => {
    if (initialSelectedPackage) {
      setActiveTab('billing');
    }
  }, [initialSelectedPackage]);

  useEffect(() => {
    const dialog = testerDialogRef.current;
    if (!dialog) return;
    if (isLiveTesterOpen) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isLiveTesterOpen]);

  const handleTesterPointerDown = (e: React.PointerEvent<HTMLDialogElement>) => {
    if ('closedBy' in HTMLDialogElement.prototype) return;
    const dialog = testerDialogRef.current;
    if (!dialog) return;
    const r = dialog.getBoundingClientRect();
    pressedOutsideTesterRef.current =
      e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };

  const handleTesterPointerUp = (e: React.PointerEvent<HTMLDialogElement>) => {
    if ('closedBy' in HTMLDialogElement.prototype) return;
    const dialog = testerDialogRef.current;
    if (!dialog || !pressedOutsideTesterRef.current) return;
    const r = dialog.getBoundingClientRect();
    const isOutside =
      e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    pressedOutsideTesterRef.current = false;
    if (isOutside) {
      dialog.close();
    }
  };

  const showSaveResult = (ok: boolean, errorMsg?: string) => {
    if (ok) {
      setSaveError(null);
      setSaveToast('Изменения сохранены');
      window.setTimeout(() => setSaveToast(null), 2600);
    } else {
      setSaveToast(null);
      setSaveError(errorMsg || 'Не удалось сохранить изменения. Проверьте подключение.');
      window.setTimeout(() => setSaveError(null), 5000);
    }
  };

  const handleSaveAgentWithToast = async (updatedAgent: AgentConfig) => {
    try {
      await onSaveAgent(updatedAgent);
      setDraftAgent(null);
      setIsAgentDirty(false);
      showSaveResult(true);
    } catch (err: unknown) {
      showSaveResult(false, err instanceof Error ? err.message : undefined);
      throw err;
    }
  };

  const handleSaveSipWithToast = async (nextSip: SipSettings) => {
    try {
      await onSaveSip(nextSip);
      showSaveResult(true);
    } catch (err: unknown) {
      showSaveResult(false, err instanceof Error ? err.message : undefined);
      throw err;
    }
  };

  const handleSaveTelegramWithToast = async (nextTg: TelegramSettings) => {
    try {
      await onSaveTelegram(nextTg);
      showSaveResult(true);
    } catch (err: unknown) {
      showSaveResult(false, err instanceof Error ? err.message : undefined);
      throw err;
    }
  };

  const handleSaveWebhookWithToast = async (nextWh: WebhookSettings) => {
    try {
      await onSaveWebhook(nextWh);
      showSaveResult(true);
    } catch (err: unknown) {
      showSaveResult(false, err instanceof Error ? err.message : undefined);
      throw err;
    }
  };

  const navigateToBillingPayment = () => {
    setActiveTab('billing');
    setIsMobileMenuOpen(false);
    setTimeout(() => {
      const el = document.getElementById('payment-section');
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }, 80);
  };

  const leadsCount = callLogs.filter((c) => c.status === 'lead_captured').length;
  const billing = user.billing;
  const freeMins = billing ? billing.freeMinutesRemaining : (user.balanceMinutes || 0);
  const unpaidDebtByn = billing ? billing.unpaidDebtByn : 0;
  const creditLimitByn = billing?.creditLimitByn ?? 100;
  const isSuspended =
    billing?.billingStatus === 'suspended' ||
    (billing?.overdueInvoicesCount || 0) > 0 ||
    unpaidDebtByn > creditLimitByn;
  const isBotOnline = agent.isActive && !isSuspended;

  const effectiveTesterAgent = isAgentDirty && draftAgent ? draftAgent : agent;

  const primaryNavItems = [
    {
      id: 'overview' as const,
      label: 'Главная',
      shortLabel: 'Главная',
      icon: <LayoutDashboard className="w-4 h-4 shrink-0" />,
      badge: undefined
    },
    {
      id: 'agent' as const,
      label: 'Настройка бота',
      shortLabel: 'Бот',
      icon: <Bot className="w-4 h-4 shrink-0" />,
      badge: isAgentDirty ? 'Черновик' : undefined
    },
    {
      id: 'leads' as const,
      label: 'Заявки',
      shortLabel: 'Заявки',
      icon: <ChecklistIcon className="w-4 h-4 shrink-0" />,
      badge: leadsCount > 0 ? `${leadsCount}` : undefined
    },
    {
      id: 'phone' as const,
      label: 'Телефония',
      shortLabel: 'Номер',
      icon: <PhoneCall className="w-4 h-4 shrink-0" />,
      badge: undefined
    },
    {
      id: 'billing' as const,
      label: 'Тариф и оплата',
      shortLabel: 'Тариф',
      icon: <Wallet className="w-4 h-4 shrink-0" />,
      badge: unpaidDebtByn >= 0.5 && isSuspended ? 'Долг' : undefined
    }
  ];

  const currentNav = primaryNavItems.find((n) => n.id === activeTab) || primaryNavItems[0];

  const renderNavButton = (item: (typeof primaryNavItems)[number]) => {
    const isActive = activeTab === item.id;
    return (
      <button
        key={item.id}
        type="button"
        aria-current={isActive ? 'page' : undefined}
        onClick={() => {
          setActiveTab(item.id);
          setIsMobileMenuOpen(false);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        className={`group w-full min-h-[42px] text-left px-3 py-2 rounded-[12px] text-[13px] flex items-center justify-between gap-2 transition-colors cursor-pointer ${
          isActive
            ? 'bg-[#0A0A0A] text-white font-semibold'
            : 'text-[#404040] hover:text-black hover:bg-[#F5F5F5] font-medium'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={`w-7 h-7 rounded-[8px] flex items-center justify-center shrink-0 transition-colors ${
              isActive
                ? 'bg-white/10 text-[#6BFF91]'
                : 'bg-[#F5F5F5] group-hover:bg-white text-black border border-black/[0.06]'
            }`}
          >
            {item.icon}
          </span>
          <span className="truncate leading-tight">{item.label}</span>
        </div>

        {item.badge && (
          <span
            className={`text-[10px] px-2 py-0.5 rounded-full font-mono font-semibold shrink-0 tabular-nums ${
              item.badge === 'Долг'
                ? 'bg-[#FE432A] text-white'
                : isActive
                ? 'bg-[#D8E738] text-black'
                : 'bg-[#EBEBEB] text-black'
            }`}
          >
            {item.badge}
          </span>
        )}
      </button>
    );
  };

  return (
    <div className="min-h-screen bg-white text-black flex font-sans selection:bg-black selection:text-white relative">
      {/* 1. Compact Left Sidebar / Mobile Modal Drawer */}
      <aside
        id="dashboard-sidebar"
        role={isMobileMenuOpen ? 'dialog' : undefined}
        aria-modal={isMobileMenuOpen ? true : undefined}
        aria-label={isMobileMenuOpen ? 'Меню личного кабинета' : undefined}
        className={`
          fixed inset-y-0 left-0 z-50 w-[min(272px,calc(100dvw-24px))] lg:w-[260px] shrink-0 bg-white border-r border-black/[0.08] flex flex-col justify-between transition-transform duration-200 ease-in-out
          lg:sticky lg:top-0 lg:h-screen lg:translate-x-0
          ${isMobileMenuOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full lg:shadow-none'}
        `}
      >
        <div className="px-5 py-4 space-y-4 overflow-y-auto voxi-scroll">
          {/* Workspace Brand */}
          <div className="flex items-center justify-between pb-3.5 border-b border-black/[0.08]">
            <button
              type="button"
              onClick={onExitToLanding}
              className="flex items-center gap-2.5 text-left group cursor-pointer"
              title="Перейти на главную страницу сайта"
            >
              <svg
                viewBox="0 0 32 32"
                aria-hidden="true"
                className="w-7 h-7 shrink-0 transition-transform group-hover:scale-105"
              >
                <rect width="32" height="32" rx="9" fill="#0A0A0A" />
                <rect x="6.5" y="14" width="2.4" height="5.2" rx="1.2" fill="#FFFFFF" />
                <rect x="10.5" y="10.5" width="2.4" height="9.8" rx="1.2" fill="#FFFFFF" />
                <path
                  d="M14.8 15.2L18.4 20.9L25.4 10.2"
                  stroke="#6BFF91"
                  strokeWidth="2.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                />
              </svg>
              <div>
                <div className="font-display font-extrabold text-[16px] tracking-[-0.04em] leading-none text-black">
                  voxi<span className="text-[#737373]">.by</span>
                </div>
                <div className="font-mono text-[9px] uppercase tracking-[0.12em] text-[#737373] mt-0.5">
                  Кабинет
                </div>
              </div>
            </button>

            <button
              ref={mobileMenuCloseBtnRef}
              type="button"
              onClick={() => closeMobileDrawer(true)}
              aria-label="Закрыть меню"
              className="lg:hidden w-9 h-9 rounded-full flex items-center justify-center text-[#737373] hover:text-black hover:bg-[#F5F5F5] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Company Status Pill */}
          <div className="px-3 py-2.5 rounded-[14px] bg-[#F5F5F5] border border-black/[0.06] space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12.5px] font-bold text-black truncate">
                {agent.companyName || user.companyName || 'Моя компания'}
              </span>
              <span
                className={`inline-flex items-center gap-1 font-mono text-[9.5px] uppercase tracking-[0.06em] font-semibold shrink-0 ${
                  isBotOnline ? 'text-[#15803D]' : isSuspended ? 'text-[#FE432A]' : 'text-[#737373]'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isBotOnline ? 'bg-[#16A34A] animate-pulse' : isSuspended ? 'bg-[#FE432A]' : 'bg-[#A3A3A3]'
                  }`}
                />
                {isBotOnline ? 'На линии' : isSuspended ? 'Лимит' : 'Пауза'}
              </span>
            </div>
            <div className="font-mono text-[11px] text-[#737373] truncate">
              {sipSettings.callerId || sipSettings.assignedDid || 'Номер не подключён'}
            </div>
          </div>

          {/* Navigation */}
          <nav className="space-y-1" aria-label="Разделы кабинета">
            {primaryNavItems.map(renderNavButton)}
          </nav>
        </div>

        {/* Bottom Sidebar: Compact Balance + Support + Account */}
        <div className="px-5 py-4 border-t border-black/[0.08] space-y-3 bg-white">
          <div className="p-3.5 rounded-[16px] bg-[#0A0A0A] text-white space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-[11.5px]">
              <span className="text-white/65">Баланс</span>
              <span className="font-mono font-bold text-[11px] text-black bg-[#6BFF91] px-2 py-0.5 rounded-full tabular-nums">
                {freeMins.toFixed(1)} мин
              </span>
            </div>

            {unpaidDebtByn > 0 && (
              <div className="flex items-baseline justify-between text-[11.5px] text-white/65">
                <span>Счёт месяца</span>
                <strong
                  className={`font-mono text-[12px] tabular-nums ${
                    isSuspended ? 'text-[#FCA5A5]' : 'text-white'
                  }`}
                >
                  {unpaidDebtByn.toFixed(2)} BYN
                </strong>
              </div>
            )}

            <button
              type="button"
              onClick={navigateToBillingPayment}
              className="w-full min-h-[34px] px-3 rounded-full bg-white hover:bg-[#D8E738] text-black text-[11.5px] font-semibold transition-colors cursor-pointer text-center"
            >
              {unpaidDebtByn > 0 ? 'Оплатить счёт' : 'Пополнить минуты'}
            </button>
          </div>

          {/* Single-row Support Links */}
          <div className="flex items-center justify-between gap-2 px-1 text-[11px] text-[#525252]">
            <span className="font-medium">Поддержка:</span>
            <div className="flex items-center gap-1.5">
              <a
                href={VOXI_CONTACTS.telegramUrl}
                target="_blank"
                rel="noopener noreferrer"
                title={`Telegram (${VOXI_CONTACTS.telegramHandle})`}
                className="voxi-hit-target px-2 py-1 rounded-full bg-[#F5F5F5] hover:bg-black hover:text-white text-black font-semibold text-[10.5px] inline-flex items-center gap-1 transition-colors"
              >
                <TelegramIcon size={11} />
                <span>TG</span>
              </a>
              <a
                href={VOXI_CONTACTS.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="WhatsApp"
                className="voxi-hit-target px-2 py-1 rounded-full bg-[#F5F5F5] hover:bg-black hover:text-white text-black font-semibold text-[10.5px] inline-flex items-center gap-1 transition-colors"
              >
                <WhatsAppIcon size={11} />
                <span>WA</span>
              </a>
              <a
                href={VOXI_CONTACTS.phoneTel}
                title={`Позвонить: ${VOXI_CONTACTS.phoneDisplay}`}
                className="voxi-hit-target px-2 py-1 rounded-full bg-[#F5F5F5] hover:bg-black hover:text-white text-black font-mono font-semibold text-[10.5px] inline-flex items-center transition-colors"
              >
                Тел
              </a>
            </div>
          </div>

          <div className="pt-2 border-t border-black/[0.06] px-1 flex items-center justify-between text-[12px] text-[#737373]">
            {onExitToLanding && (
              <button
                type="button"
                onClick={onExitToLanding}
                className="voxi-hit-target hover:text-black flex items-center gap-1.5 font-medium transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>На сайт</span>
              </button>
            )}

            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="voxi-hit-target hover:text-[#FE432A] flex items-center gap-1.5 font-medium transition-colors cursor-pointer"
                title="Выйти из аккаунта"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Выход</span>
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Backdrop overlay for mobile drawer */}
      {isMobileMenuOpen && (
        <div
          onClick={() => closeMobileDrawer(true)}
          aria-hidden="true"
          className="fixed inset-0 bg-black/40 backdrop-blur-xs z-40 lg:hidden"
        />
      )}

      {/* 2. Main Content Canvas */}
      <div
        {...(isMobileMenuOpen ? { inert: true } : {})}
        className="flex-1 flex flex-col min-w-0 relative z-10 bg-white"
      >
        {/* Compact Sticky Topbar (zero duplicate widgets on desktop) */}
        <header className="h-[56px] sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-black/[0.08] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              ref={mobileMenuOpenBtnRef}
              type="button"
              onClick={() => setIsMobileMenuOpen(true)}
              aria-label="Открыть меню аккаунта и поддержки"
              aria-expanded={isMobileMenuOpen}
              aria-controls="dashboard-sidebar"
              className="lg:hidden w-9 h-9 -ml-1 rounded-full flex items-center justify-center text-black hover:bg-[#F5F5F5] cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>

            <span className="font-display text-[15px] font-bold tracking-[-0.02em] text-black truncate">
              {currentNav.label}
            </span>

            {/* Show compact balance pill in topbar ONLY on <lg screens where sidebar is hidden */}
            {activeTab !== 'billing' && (
              <button
                type="button"
                onClick={() => setActiveTab('billing')}
                className="lg:hidden inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono font-semibold bg-[#F5F5F5] text-black border border-black/[0.06] shrink-0 cursor-pointer tabular-nums"
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isBotOnline ? 'bg-[#16A34A]' : isSuspended ? 'bg-[#FE432A]' : 'bg-[#A3A3A3]'
                  }`}
                />
                <span>{freeMins > 0 ? `${freeMins.toFixed(0)} мин` : `${unpaidDebtByn.toFixed(2)} BYN`}</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsGuideOpen(true)}
              aria-label="Шпаргалка: как запустить бота"
              title="Краткая пошаговая шпаргалка по запуску"
              className="min-h-[36px] px-3 rounded-full bg-white hover:bg-[#F5F5F5] border border-black/[0.12] text-black text-[12px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <HelpCircle className="w-4 h-4 text-black shrink-0" />
              <span className="hidden sm:inline">Шпаргалка</span>
            </button>

            <button
              type="button"
              onClick={() => setIsLiveTesterOpen(true)}
              title="Проверить диалог с вашим ботом голосом или текстом"
              className="min-h-[36px] px-3.5 sm:px-4 rounded-full bg-black hover:bg-[#171717] text-white text-[12px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Radio className="w-4 h-4 text-[#6BFF91] shrink-0" />
              <span className="hidden sm:inline">Тестовый звонок</span>
              <span className="sm:hidden">Тест бота</span>
            </button>
          </div>
        </header>

        {/* Bottom-right Save / Error Toast */}
        {(saveToast || saveError) && (
          <div
            role={saveError ? 'alert' : 'status'}
            aria-live="polite"
            className={`fixed bottom-20 lg:bottom-5 right-4 left-4 sm:left-auto sm:max-w-sm z-50 px-4 py-3 rounded-[14px] text-[13px] font-semibold flex items-center gap-2.5 shadow-xl border ${
              saveError
                ? 'bg-[#FFF5F3] text-[#991B1B] border-[#FE432A]/40'
                : 'bg-[#0A0A0A] text-white border-white/10'
            }`}
          >
            <CheckCircle2 className={`w-4 h-4 shrink-0 ${saveError ? 'text-[#FE432A]' : 'text-[#6BFF91]'}`} />
            <span>{saveError || saveToast}</span>
          </div>
        )}

        {/* Tab Body */}
        <div className="flex-1 px-4 py-5 pb-36 sm:px-6 lg:px-10 lg:py-7 lg:pb-16 max-w-[1060px] mx-auto w-full">
          {activeTab === 'overview' && (
            <SimpleOverviewTab
              user={user}
              agent={agent}
              callLogs={callLogs}
              sipSettings={sipSettings}
              onNavigateTab={(t) => {
                if (t === 'calls' || t === 'leads') setActiveTab('leads');
                else if (t === 'integrations' || t === 'phone') setActiveTab('phone');
                else if (t === 'agent') setActiveTab('agent');
                else if (t === 'billing') setActiveTab('billing');
                else setActiveTab('overview');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onOpenVoiceTest={() => setIsLiveTesterOpen(true)}
              onToggleActive={() => void handleSaveAgentWithToast({ ...agent, isActive: !agent.isActive }).catch(() => {})}
              onOpenTopUp={navigateToBillingPayment}
            />
          )}

          {activeTab === 'agent' && (
            <SimpleAgentTab
              agent={agent}
              initialDraft={draftAgent}
              onDraftChange={(nextDraft, dirty) => {
                setDraftAgent(dirty ? nextDraft : null);
                setIsAgentDirty(dirty);
              }}
              onSaveAgent={handleSaveAgentWithToast}
              onOpenVoiceTest={() => setIsLiveTesterOpen(true)}
            />
          )}

          {activeTab === 'leads' && (
            <LeadsTab
              callLogs={callLogs}
              agent={agent}
              onSaveAgent={handleSaveAgentWithToast}
              telegramSettings={telegramSettings}
              onSaveTelegram={handleSaveTelegramWithToast}
              webhookSettings={webhookSettings}
              onSaveWebhook={handleSaveWebhookWithToast}
              onOpenVoiceTest={() => setIsLiveTesterOpen(true)}
            />
          )}

          {activeTab === 'phone' && (
            <PhoneTab
              agent={agent}
              onSaveAgent={handleSaveAgentWithToast}
              sipSettings={sipSettings}
              onSaveSip={handleSaveSipWithToast}
              numberRentalMode={user.billing?.numberRentalMode}
              onUserUpdated={onUserUpdated}
            />
          )}

          {activeTab === 'billing' && (
            <BillingTab
              user={user}
              sipSettings={sipSettings}
              onSaveSip={handleSaveSipWithToast}
              onUserUpdated={onUserUpdated}
              onNavigateTab={(t) => {
                setActiveTab(t);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              initialSelectedPackage={initialSelectedPackage}
              onInitialPackageConsumed={onInitialPackageConsumed}
            />
          )}
        </div>
      </div>

      {/* 3. Mobile Bottom Tab Bar (<lg) for 1-thumb switching */}
      <nav
        {...(isMobileMenuOpen ? { inert: true } : {})}
        aria-label="Быстрая навигация по разделам"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-black/[0.08] voxi-safe-bottom"
      >
        <div className="grid grid-cols-5 gap-0.5 px-1.5 pt-1.5">
          {primaryNavItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => {
                  setActiveTab(item.id);
                  setIsMobileMenuOpen(false);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`relative min-h-[48px] py-1 px-1 rounded-[12px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                  isActive ? 'text-black font-bold bg-[#F5F5F5]' : 'text-[#737373] font-medium hover:text-black'
                }`}
              >
                <span className={isActive ? 'text-black' : 'text-[#737373]'}>{item.icon}</span>
                <span className="text-[10.5px] leading-tight truncate max-w-full">{item.shortLabel}</span>
                {item.badge && (
                  <span
                    className={`absolute top-1 right-2 w-2 h-2 rounded-full ${
                      item.badge === 'Долг' ? 'bg-[#FE432A]' : 'bg-[#16A34A]'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Unified Live Bot Tester Native Modal Dialog */}
      <dialog
        ref={testerDialogRef}
        {...({ closedby: 'any' } as React.DialogHTMLAttributes<HTMLDialogElement>)}
        aria-labelledby="live-tester-dialog-title"
        onClose={() => setIsLiveTesterOpen(false)}
        onPointerDown={handleTesterPointerDown}
        onPointerUp={handleTesterPointerUp}
        style={{ '--dialog-max-w': '28rem' } as React.CSSProperties}
        className="voxi-modal-dialog rounded-[24px] shadow-2xl overflow-hidden"
      >
        {isLiveTesterOpen && (
          <div className="p-5 sm:p-6 max-h-[88dvh] overflow-y-auto voxi-scroll">
            <div className="flex items-center justify-between pb-3.5 mb-4 border-b border-black/[0.08] gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-7 h-7 rounded-full bg-black text-[#6BFF91] flex items-center justify-center shrink-0">
                  <Radio className="w-3.5 h-3.5" />
                </span>
                <h1 id="live-tester-dialog-title" className="font-display text-[14.5px] font-bold text-black truncate">
                  Тест бота · {effectiveTesterAgent.companyName || user.companyName || 'Компания'}
                </h1>
                {isAgentDirty && (
                  <span className="font-mono text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#D8E738] text-black shrink-0">
                    Черновик
                  </span>
                )}
              </div>
              <button
                type="button"
                aria-label="Закрыть тестовый звонок"
                onClick={() => setIsLiveTesterOpen(false)}
                className="w-9 h-9 rounded-full flex items-center justify-center text-[#737373] hover:text-black hover:bg-[#F5F5F5] cursor-pointer shrink-0 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <LiveBotTester
              agent={effectiveTesterAgent}
              onCallCompleted={onCallCompleted}
            />
          </div>
        )}
      </dialog>

      {/* Guide Modal */}
      <GuideModal
        isOpen={isGuideOpen}
        onClose={() => setIsGuideOpen(false)}
      />
    </div>
  );
};
