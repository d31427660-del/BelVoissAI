import { getSavedCookieConsent } from '../components/CookieConsentBanner';

export type AnalyticsGoal =
  | 'lead_submitted'
  | 'voice_demo_opened'
  | 'demo_phone_click'
  | 'roi_calculator_used'
  | 'auth_login_success';

declare global {
  interface Window {
    ym?: (id: number, method: string, ...args: unknown[]) => void;
    __voxiYmInitialized?: boolean;
  }
}

let cachedMetrikaId: number | null | undefined;

export function getYandexMetrikaId(): number | null {
  if (cachedMetrikaId !== undefined) return cachedMetrikaId;
  if (typeof window === 'undefined') return null;

  const fromEnv = (import.meta.env.VITE_YANDEX_METRIKA_ID || '').trim();
  const fromMeta =
    document.querySelector('meta[name="voxi-ym-id"]')?.getAttribute('content')?.trim() || '';
  const raw = fromEnv || fromMeta;

  if (/^\d{5,12}$/.test(raw)) {
    cachedMetrikaId = Number(raw);
    return cachedMetrikaId;
  }

  cachedMetrikaId = null;
  return null;
}

export function isAnalyticsConsented(): boolean {
  if (typeof window === 'undefined') return false;
  return getSavedCookieConsent()?.analytics === true;
}

export function initAnalyticsIfConsented(): void {
  if (typeof window === 'undefined') return;
  if (!isAnalyticsConsented()) return;

  const counterId = getYandexMetrikaId();
  if (!counterId || window.__voxiYmInitialized) return;
  window.__voxiYmInitialized = true;

  const w = window as unknown as Record<string, unknown>;
  if (typeof w.ym !== 'function') {
    const ymQueue = function (...args: unknown[]) {
      const q = (ymQueue as unknown as { a?: unknown[][] }).a || [];
      q.push(args);
      (ymQueue as unknown as { a?: unknown[][] }).a = q;
    };
    (ymQueue as unknown as { l?: number }).l = Date.now();
    w.ym = ymQueue;
  }

  const existing = document.querySelector('script[src*="mc.yandex.ru/metrika/tag.js"]');
  if (!existing) {
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://mc.yandex.ru/metrika/tag.js';
    document.head.appendChild(script);
  }

  window.ym?.(counterId, 'init', {
    clickmap: true,
    trackLinks: true,
    accurateTrackBounce: true,
    webvisor: false,
    triggerEvent: true,
  });
}

export function trackGoal(goal: AnalyticsGoal, params?: Record<string, unknown>): void {
  if (!isAnalyticsConsented()) return;
  const counterId = getYandexMetrikaId();
  if (!counterId) return;
  initAnalyticsIfConsented();
  try {
    if (params) {
      window.ym?.(counterId, 'reachGoal', goal, params);
    } else {
      window.ym?.(counterId, 'reachGoal', goal);
    }
  } catch {
    // ignore analytics errors
  }
}

export function trackPageView(path: string, title?: string): void {
  if (!isAnalyticsConsented()) return;
  const counterId = getYandexMetrikaId();
  if (!counterId) return;
  initAnalyticsIfConsented();
  try {
    window.ym?.(counterId, 'hit', path, title ? { title } : undefined);
  } catch {
    // ignore analytics errors
  }
}
