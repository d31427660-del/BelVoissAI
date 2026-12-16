import React, { useState, useEffect } from 'react';
import { ShieldCheckIcon, SettingsIcon, CheckCircleIcon } from '@solar-icons/react/bold-duotone';
import { initAnalyticsIfConsented } from '../lib/analytics';

export interface CookiePreferences {
  necessary: true;
  functional: boolean;
  analytics: boolean;
  updatedAt: string;
  version: number;
}

export const COOKIE_CONSENT_STORAGE_KEY = 'voxi_cookie_consent_v1';

export function getSavedCookieConsent(): CookiePreferences | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(COOKIE_CONSENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.necessary === true && typeof parsed.functional === 'boolean' && typeof parsed.analytics === 'boolean') {
      return parsed as CookiePreferences;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

interface CookieConsentBannerProps {
  onOpenPrivacyPolicy: () => void;
  forceOpenTrigger?: number;
}

export const CookieConsentBanner: React.FC<CookieConsentBannerProps> = ({
  onOpenPrivacyPolicy,
  forceOpenTrigger = 0,
}) => {
  const [isVisible, setIsVisible] = useState<boolean>(false);
  const [showDetails, setShowDetails] = useState<boolean>(false);
  const [functional, setFunctional] = useState<boolean>(false);
  const [analytics, setAnalytics] = useState<boolean>(false);

  useEffect(() => {
    const saved = getSavedCookieConsent();
    if (!saved) {
      setIsVisible(true);
    } else {
      setFunctional(saved.functional);
      setAnalytics(saved.analytics);
    }
  }, []);

  useEffect(() => {
    if (forceOpenTrigger > 0) {
      const saved = getSavedCookieConsent();
      if (saved) {
        setFunctional(saved.functional);
        setAnalytics(saved.analytics);
      }
      setShowDetails(true);
      setIsVisible(true);
    }
  }, [forceOpenTrigger]);

  const savePreferences = (nextFunctional: boolean, nextAnalytics: boolean) => {
    const payload: CookiePreferences = {
      necessary: true,
      functional: nextFunctional,
      analytics: nextAnalytics,
      updatedAt: new Date().toISOString(),
      version: 1,
    };
    try {
      localStorage.setItem(COOKIE_CONSENT_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore quota errors
    }
    setFunctional(nextFunctional);
    setAnalytics(nextAnalytics);
    setShowDetails(false);
    setIsVisible(false);
    window.dispatchEvent(new CustomEvent('voxi:cookie-consent', { detail: payload }));
    if (nextAnalytics) {
      initAnalyticsIfConsented();
    }
  };

  useEffect(() => {
    if (!isVisible) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowDetails(false);
        setIsVisible(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isVisible]);

  if (!isVisible) return null;

  return (
    <aside
      role="region"
      aria-label="Уведомление об использовании файлов cookie"
      className="fixed bottom-3 left-3 right-3 sm:right-auto sm:left-5 sm:max-w-[420px] z-50 max-h-[70vh] overflow-y-auto rounded-[20px] bg-white border border-black/[0.14] shadow-[0_20px_50px_-12px_rgba(0,0,0,0.22)] p-3.5 sm:p-4 text-black"
    >
      <div className="space-y-2.5">
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <div
              className="w-7 h-7 rounded-[9px] bg-[#0A0A0A] text-[#6BFF91] flex items-center justify-center shrink-0 mt-0.5"
              aria-hidden="true"
            >
              <ShieldCheckIcon size={15} />
            </div>
            <div className="space-y-0.5 min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h2 className="font-display text-[12.5px] font-bold text-black tracking-[-0.01em]">
                  Файлы cookie · Закон РБ № 99‑З
                </h2>
                <button
                  type="button"
                  onClick={() => setShowDetails((prev) => !prev)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F5F5F5] hover:bg-black hover:text-white border border-black/[0.08] text-[#404040] text-[10.5px] font-medium transition-colors cursor-pointer"
                >
                  <SettingsIcon size={11} aria-hidden="true" />
                  <span>{showDetails ? 'Скрыть' : 'Настроить'}</span>
                </button>
              </div>
              <p className="text-[11px] text-[#525252] leading-snug">
                Технические cookie нужны для работы кабинета, аналитические — только с согласия.{' '}
                <button
                  type="button"
                  onClick={onOpenPrivacyPolicy}
                  className="text-black underline underline-offset-2 font-semibold cursor-pointer inline"
                >
                  Политика
                </button>
              </p>
            </div>
          </div>
        </div>

        {showDetails && (
          <div className="p-3 rounded-[14px] bg-[#F5F5F5] border border-black/[0.08] space-y-2.5 text-xs">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-semibold text-black flex flex-wrap items-center gap-1.5">
                  <span>Технические (обязательные)</span>
                  <span className="font-mono text-[9.5px] uppercase px-2 py-0.5 rounded-full bg-[#6BFF91] text-black font-bold whitespace-nowrap shrink-0">
                    Всегда
                  </span>
                </div>
                <p className="text-[11px] text-[#525252] mt-0.5">
                  Авторизация в личном кабинете, защита сессии и сохранение настроек cookie.
                </p>
              </div>
              <input
                type="checkbox"
                checked
                disabled
                aria-label="Технические обязательные файлы cookie"
                className="w-4 h-4 rounded accent-black mt-0.5 opacity-70"
              />
            </div>

            <div className="border-t border-black/[0.08] pt-2 flex items-start justify-between gap-3">
              <label htmlFor="cookie-functional" className="cursor-pointer">
                <div className="font-semibold text-black">Функциональные</div>
                <p className="text-[11px] text-[#525252] mt-0.5">
                  Запоминают выбранный голос ассистента (Анна / Максим) и сферу бизнеса.
                </p>
              </label>
              <input
                id="cookie-functional"
                type="checkbox"
                checked={functional}
                onChange={(e) => setFunctional(e.target.checked)}
                className="w-4 h-4 rounded accent-black mt-0.5 cursor-pointer shrink-0"
              />
            </div>

            <div className="border-t border-black/[0.08] pt-2 flex items-start justify-between gap-3">
              <label htmlFor="cookie-analytics" className="cursor-pointer">
                <div className="font-semibold text-black">Аналитические</div>
                <p className="text-[11px] text-[#525252] mt-0.5">
                  Обезличенная статистика посещаемости и конверсий сайта (Яндекс.Метрика, без записи ввода в формы) — включается только с вашего согласия.
                </p>
              </label>
              <input
                id="cookie-analytics"
                type="checkbox"
                checked={analytics}
                onChange={(e) => setAnalytics(e.target.checked)}
                className="w-4 h-4 rounded accent-black mt-0.5 cursor-pointer shrink-0"
              />
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => (showDetails ? savePreferences(functional, analytics) : savePreferences(true, true))}
            className="min-h-[40px] px-3.5 py-2 rounded-full bg-black hover:bg-[#171717] text-white text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <CheckCircleIcon size={14} className="text-[#6BFF91]" aria-hidden="true" />
            <span>{showDetails ? 'Сохранить выбор' : 'Принять все'}</span>
          </button>

          <button
            type="button"
            onClick={() => savePreferences(false, false)}
            className="min-h-[40px] px-3.5 py-2 rounded-full bg-[#F5F5F5] hover:bg-[#EBEBEB] border border-black/[0.12] text-black text-[12px] font-semibold inline-flex items-center justify-center transition-colors cursor-pointer whitespace-nowrap"
          >
            Только необходимые
          </button>
        </div>
      </div>
    </aside>
  );
};
