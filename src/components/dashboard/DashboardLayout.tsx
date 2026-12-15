import React, { useState, useEffect, useRef } from 'react';
import {
  Widget5Icon as LayoutDashboard,
  ChecklistIcon,
  SoundwaveCircleIcon as Radio,
  Logout2Icon as LogOut,
  HamburgerMenuIcon as Menu,
  CloseCircleIcon as X,
  WalletMoneyIcon as Wallet,
} from '@solar-icons/react/bold-duotone';
import { AgentConfig, CallLog, SipSettings, TelegramSettings, WebhookSettings, UserSession } from '../../types';
import { SimpleOverviewTab } from './SimpleOverviewTab';
import { LeadsTab } from './LeadsTab';
import { BillingTab } from './BillingTab';
import { LiveBotTester } from './LiveBotTester';
import { ispChangePassword, ispToggleMyBot } from '../../lib/ispDbClient';
import { VOXI_CONTACTS, TelegramIcon } from '../../lib/contacts';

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
  callLogs: CallLog[];
  onCallCompleted?: (log: CallLog) => void;
  onOpenVoiceTest: () => void;
  onToggleAgentState?: (isActive: boolean) => void;
  onExitToLanding?: () => void;
  onLogout?: () => void;
}

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({
  user,
  agent,
  sipSettings,
  telegramSettings,
  webhookSettings,
  callLogs,
  onCallCompleted,
  onToggleAgentState,
  onExitToLanding,
  onLogout,
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'leads' | 'billing'>('overview');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isLiveTesterOpen, setIsLiveTesterOpen] = useState(false);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [curPwd, setCurPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [pwdError, setPwdError] = useState<string | null>(null);
  const [isChangingPwd, setIsChangingPwd] = useState(false);
  const [saveToast, setSaveToast] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const testerDialogRef = useRef<HTMLDialogElement>(null);
  const passwordDialogRef = useRef<HTMLDialogElement>(null);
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

  const handleToggleLineActive = async () => {
    try {
      const next = await ispToggleMyBot(!agent.isActive);
      onToggleAgentState?.(next);
      setSaveError(null);
      setSaveToast(next ? 'Линия перехвата включена' : 'Линия поставлена на паузу');
      window.setTimeout(() => setSaveToast(null), 2600);
    } catch (err: unknown) {
      setSaveToast(null);
      setSaveError(err instanceof Error ? err.message : 'Не удалось изменить статус линии');
      window.setTimeout(() => setSaveError(null), 5000);
    }
  };

  useEffect(() => {
    const dialog = passwordDialogRef.current;
    if (!dialog) return;
    if (isPasswordModalOpen) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isPasswordModalOpen]);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isChangingPwd) return;
    setPwdError(null);
    if (!curPwd || newPwd.length < 6) {
      setPwdError('Укажите текущий пароль и новый пароль (минимум 6 символов).');
      return;
    }
    setIsChangingPwd(true);
    try {
      const res = await ispChangePassword(curPwd, newPwd);
      if (res.ok) {
        setIsPasswordModalOpen(false);
        setCurPwd('');
        setNewPwd('');
        setSaveToast(res.message || 'Пароль успешно обновлён');
        window.setTimeout(() => setSaveToast(null), 3000);
      } else {
        setPwdError(res.error || 'Не удалось сменить пароль');
      }
    } finally {
      setIsChangingPwd(false);
    }
  };

  const realCallLogs = callLogs.filter(
    (c) => !c.isTest && !c.id.startsWith('call-live-') && !c.id.startsWith('test-')
  );
  const leadsCount =
    user.callStats?.leadsCount ?? realCallLogs.filter((c) => c.status === 'lead_captured').length;
  const billing = user.billing;
  const unpaidDebtByn = billing ? billing.unpaidDebtByn : 0;
  const creditLimitByn = 100;
  const isSuspended =
    billing?.billingStatus === 'suspended' ||
    (billing?.overdueInvoicesCount || 0) > 0 ||
    unpaidDebtByn >= creditLimitByn;
  const isBotOnline = agent.isActive && !isSuspended;

  const primaryNavItems = [
    {
      id: 'overview' as const,
      label: 'Главная',
      icon: <LayoutDashboard className="w-4 h-4 shrink-0" />,
      badge: undefined,
    },
    {
      id: 'leads' as const,
      label: 'Звонки и заявки',
      icon: <ChecklistIcon className="w-4 h-4 shrink-0" />,
      badge: leadsCount > 0 ? `${leadsCount}` : undefined,
    },
    {
      id: 'billing' as const,
      label: 'Счёт и оплата',
      icon: <Wallet className="w-4 h-4 shrink-0" />,
      badge: unpaidDebtByn >= 0.5 ? `${unpaidDebtByn.toFixed(0)} BYN` : undefined,
      isUrgent: isSuspended,
    },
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
        className={`group w-full min-h-[44px] text-left px-3 py-2 rounded-[12px] text-[13.5px] flex items-center justify-between gap-2 transition-colors cursor-pointer ${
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
              item.isUrgent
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
      {/* Left Sidebar */}
      <aside
        id="dashboard-sidebar"
        role={isMobileMenuOpen ? 'dialog' : undefined}
        aria-modal={isMobileMenuOpen ? true : undefined}
        aria-label={isMobileMenuOpen ? 'Меню личного кабинета' : undefined}
        className={`
          fixed inset-y-0 left-0 z-50 w-[min(272px,calc(100dvw_-_24px))] lg:w-[260px] shrink-0 bg-white border-r border-black/[0.08] flex flex-col justify-between transition-transform duration-200 ease-in-out overflow-hidden
          lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 lg:visible lg:pointer-events-auto
          ${isMobileMenuOpen ? 'translate-x-0 visible pointer-events-auto shadow-2xl' : '-translate-x-full invisible pointer-events-none lg:shadow-none'}
        `}
      >
        <div className="px-5 py-4 space-y-4 overflow-y-auto voxi-scroll">
          {/* Brand */}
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
                <div className="font-display text-[17px] font-bold tracking-[-0.04em] leading-none text-black">
                  voxi<span className="text-[#737373]">.by</span>
                </div>
                <span className="font-mono text-[9.5px] uppercase tracking-[0.09em] text-[#737373]">
                  КАБИНЕТ РУКОВОДИТЕЛЯ
                </span>
              </div>
            </button>

            <button
              ref={mobileMenuCloseBtnRef}
              type="button"
              aria-label="Закрыть меню"
              onClick={() => closeMobileDrawer(true)}
              className="lg:hidden w-9 h-9 rounded-full bg-[#F5F5F5] text-black flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Status & Bill Pill */}
          <button
            type="button"
            onClick={() => {
              setActiveTab('billing');
              setIsMobileMenuOpen(false);
            }}
            className="w-full p-3.5 rounded-[16px] bg-[#0A0A0A] text-white text-left space-y-2 hover:bg-[#171717] transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.08em] text-white/70">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isBotOnline ? 'bg-[#6BFF91]' : isSuspended ? 'bg-[#FE432A]' : 'bg-white/40'
                  }`}
                />
                {isBotOnline ? 'На линии' : isSuspended ? 'Лимит 100 BYN' : 'Пауза'}
              </span>
              <span className="font-mono text-[10px] text-[#6BFF91]">0.65 BYN/мин</span>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-display text-lg font-bold tabular-nums">
                {unpaidDebtByn.toFixed(2)} BYN
              </span>
              <span className="font-mono text-[10.5px] text-white/55">лимит 100 BYN</span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  isSuspended ? 'bg-[#FE432A]' : 'bg-[#6BFF91]'
                }`}
                style={{ width: `${Math.min(100, (unpaidDebtByn / 100) * 100)}%` }}
              />
            </div>
          </button>

          {/* 3 Clean Tabs */}
          <nav aria-label="Разделы личного кабинета" className="space-y-1">
            {primaryNavItems.map(renderNavButton)}
          </nav>

          {/* Test Bot Voice Button */}
          <div className="pt-2 border-t border-black/[0.08]">
            <button
              type="button"
              onClick={() => {
                setIsMobileMenuOpen(false);
                setIsLiveTesterOpen(true);
              }}
              className="w-full min-h-[42px] px-3.5 py-2 rounded-full bg-[#D8E738] hover:bg-[#CFDF2E] text-black text-[12.5px] font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Radio className="w-4 h-4 shrink-0" />
              <span>Послушать своего бота</span>
            </button>
          </div>
        </div>

        {/* Bottom User & Support Footer */}
        <div className="px-5 py-4 border-t border-black/[0.08] space-y-2.5 bg-[#FAFAFA]">
          <div className="min-w-0">
            <div className="text-[12.5px] font-bold text-black truncate">
              {user.companyName || 'Компания'}
            </div>
            <div className="text-[11px] text-[#737373] truncate font-mono">
              {user.unp ? `УНП ${user.unp} · ` : ''}{user.email}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <a
              href={VOXI_CONTACTS.telegramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[#404040] hover:text-black transition-colors"
            >
              <TelegramIcon size={13} />
              <span>Поддержка</span>
            </a>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  setPwdError(null);
                  setCurPwd('');
                  setNewPwd('');
                  setIsPasswordModalOpen(true);
                }}
                className="text-[11.5px] font-medium text-[#525252] hover:text-black transition-colors cursor-pointer"
              >
                Пароль
              </button>

              {onLogout && (
                <button
                  type="button"
                  onClick={onLogout}
                  className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[#525252] hover:text-[#FE432A] transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Выйти</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Backdrop */}
      {isMobileMenuOpen && (
        <div
          aria-hidden="true"
          onClick={() => closeMobileDrawer(true)}
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-xs lg:hidden"
        />
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Mobile Header */}
        <header className="lg:hidden sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-black/[0.08] px-4 h-[60px] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              ref={mobileMenuOpenBtnRef}
              type="button"
              aria-label="Открыть меню кабинета"
              aria-expanded={isMobileMenuOpen}
              aria-controls="dashboard-sidebar"
              onClick={() => setIsMobileMenuOpen(true)}
              className="w-10 h-10 rounded-full bg-[#F5F5F5] text-black flex items-center justify-center shrink-0 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="font-display text-[16px] font-bold text-black truncate">
              {currentNav.label}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setIsLiveTesterOpen(true)}
            className="min-h-[36px] px-3.5 rounded-full bg-black text-white text-[12px] font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Radio className="w-3.5 h-3.5 text-[#6BFF91]" />
            <span>Тест</span>
          </button>
        </header>

        {/* Save / Error Toast */}
        {(saveToast || saveError) && (
          <div
            role={saveError ? 'alert' : 'status'}
            className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-2xl text-[12.5px] font-semibold shadow-xl ${
              saveError ? 'bg-[#FE432A] text-white' : 'bg-[#0A0A0A] text-white'
            }`}
          >
            {saveError || saveToast}
          </div>
        )}

        <div className="flex-1 w-full max-w-5xl mx-auto p-4 sm:p-6 lg:p-8">
          {activeTab === 'overview' && (
            <SimpleOverviewTab
              user={user}
              agent={agent}
              callLogs={callLogs}
              sipSettings={sipSettings}
              onNavigateTab={(tab) => setActiveTab(tab)}
              onOpenVoiceTest={() => setIsLiveTesterOpen(true)}
              onToggleActive={handleToggleLineActive}
            />
          )}

          {activeTab === 'leads' && (
            <LeadsTab
              callLogs={callLogs}
              agent={agent}
              onSaveAgent={async () => {}}
              telegramSettings={telegramSettings}
              onSaveTelegram={async () => {}}
              webhookSettings={webhookSettings}
              onSaveWebhook={async () => {}}
              onOpenVoiceTest={() => setIsLiveTesterOpen(true)}
              allowIntegrationSettings={false}
            />
          )}

          {activeTab === 'billing' && (
            <BillingTab user={user} sipSettings={sipSettings} />
          )}
        </div>
      </div>

      {/* Modal Voice Tester */}
      <dialog
        ref={testerDialogRef}
        {...({ closedby: 'any' } as React.DialogHTMLAttributes<HTMLDialogElement>)}
        aria-labelledby="live-tester-dialog-title"
        onClose={() => setIsLiveTesterOpen(false)}
        onPointerDown={handleTesterPointerDown}
        onPointerUp={handleTesterPointerUp}
        className="w-[calc(100%-1.5rem)] max-w-2xl rounded-[24px] bg-white border border-black/[0.12] shadow-2xl p-0 text-black backdrop:bg-black/65 backdrop:backdrop-blur-xs m-auto"
      >
        <div className="px-5 py-4 border-b border-black/[0.08] flex items-center justify-between">
          <h2 id="live-tester-dialog-title" className="font-display text-[17px] font-bold text-black">
            Проверка голосового ИИ-перехватчика
          </h2>
          <button
            type="button"
            aria-label="Закрыть проверку бота"
            onClick={() => setIsLiveTesterOpen(false)}
            className="w-9 h-9 rounded-full bg-[#F5F5F5] hover:bg-black hover:text-white text-black flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 sm:p-6 max-h-[82vh] overflow-y-auto">
          {isLiveTesterOpen && (
            <LiveBotTester agent={agent} onCallCompleted={onCallCompleted} />
          )}
        </div>
      </dialog>
      {/* Change Password Modal */}
      <dialog
        ref={passwordDialogRef}
        {...({ closedby: 'any' } as React.DialogHTMLAttributes<HTMLDialogElement>)}
        aria-labelledby="change-password-dialog-title"
        onClose={() => setIsPasswordModalOpen(false)}
        className="w-[calc(100%-1.5rem)] max-w-md rounded-[24px] bg-white border border-black/[0.12] shadow-2xl p-0 text-black backdrop:bg-black/65 backdrop:backdrop-blur-xs m-auto"
      >
        <div className="px-5 py-4 border-b border-black/[0.08] flex items-center justify-between">
          <h2 id="change-password-dialog-title" className="font-display text-[17px] font-bold text-black">
            Смена пароля кабинета
          </h2>
          <button
            type="button"
            aria-label="Закрыть окно смены пароля"
            onClick={() => setIsPasswordModalOpen(false)}
            className="w-9 h-9 rounded-full bg-[#F5F5F5] hover:bg-black hover:text-white text-black flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <form onSubmit={handlePasswordSubmit} className="p-5 space-y-4 text-[13px]">
          {pwdError && (
            <div role="alert" className="p-3 rounded-[12px] bg-[#FFF5F3] border border-[#FE432A]/40 text-[#991B1B] text-[12.5px] font-medium">
              {pwdError}
            </div>
          )}
          <div>
            <label htmlFor="cab-cur-pwd" className="block text-[12px] font-semibold text-black mb-1">
              Текущий пароль
            </label>
            <input
              id="cab-cur-pwd"
              type="password"
              autoComplete="current-password"
              required
              value={curPwd}
              onChange={(e) => setCurPwd(e.target.value)}
              className="w-full px-3.5 py-2.5 min-h-[42px] rounded-[12px] bg-[#F5F5F5] focus:bg-white border border-black/[0.1] focus:border-black text-black focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="cab-new-pwd" className="block text-[12px] font-semibold text-black mb-1">
              Новый пароль (минимум 6 символов)
            </label>
            <input
              id="cab-new-pwd"
              type="password"
              autoComplete="new-password"
              required
              minLength={6}
              value={newPwd}
              onChange={(e) => setNewPwd(e.target.value)}
              className="w-full px-3.5 py-2.5 min-h-[42px] rounded-[12px] bg-[#F5F5F5] focus:bg-white border border-black/[0.1] focus:border-black text-black focus:outline-none"
            />
          </div>
          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setIsPasswordModalOpen(false)}
              className="min-h-[40px] px-4 rounded-full bg-[#F5F5F5] text-[#525252] hover:text-black text-xs font-semibold cursor-pointer"
            >
              Отмена
            </button>
            <button
              type="submit"
              disabled={isChangingPwd}
              className="min-h-[40px] px-5 rounded-full bg-black hover:bg-[#222222] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {isChangingPwd ? 'Сохраняем...' : 'Обновить пароль'}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
};
