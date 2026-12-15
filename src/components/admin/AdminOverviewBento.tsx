import React from 'react';
import {
  UsersGroupTwoRoundedIcon as UsersIcon,
  WalletMoneyIcon as WalletIcon,
  PhoneCallingRoundedIcon as TelephonyIcon,
  ShieldCheckIcon,
  CpuBoltIcon as BotIcon,
  DocumentTextIcon,
  SettingsIcon,
} from '@solar-icons/react/bold-duotone';
import {
  LeadRequestItem,
  PlatformClient,
  PlatformMonthlyInvoice,
  PlatformTelephonyLog,
} from '../../lib/adminData';
import { PlatformSystemHealth } from '../../types';

interface AdminOverviewBentoProps {
  clients: PlatformClient[];
  monthlyInvoices: PlatformMonthlyInvoice[];
  telephonyLogs: PlatformTelephonyLog[];
  leadRequests: LeadRequestItem[];
  systemHealth?: PlatformSystemHealth | null;
  totalRevenueByn: number;
  totalMinutesSpent: number;
  totalActiveClients: number;
  isDbConnected: boolean;
  isLoadingAdminData: boolean;
  onRefresh: () => void;
  onCreateClient: (lead?: LeadRequestItem) => void;
  onOpenFirstSip: () => void;
  onOpenClientConfig: (client: PlatformClient) => void;
  onNavigateTab: (tab: 'overview' | 'clients' | 'billing' | 'telephony' | 'settings') => void;
  onCloseMonth: () => void;
}

const HATCH_DARK =
  'repeating-linear-gradient(-45deg, rgba(255,255,255,0.055) 0px, rgba(255,255,255,0.055) 5px, transparent 5px, transparent 11px)';
const HATCH_BLUE_CARD =
  'repeating-linear-gradient(-45deg, rgba(255,255,255,0.08) 0px, rgba(255,255,255,0.08) 5px, transparent 5px, transparent 11px), linear-gradient(135deg, #2F44FF 0%, #4658FF 100%)';
const HATCH_BLUE_TALL =
  'repeating-linear-gradient(-45deg, rgba(255,255,255,0.08) 0px, rgba(255,255,255,0.08) 5px, transparent 5px, transparent 11px), linear-gradient(180deg, #2F44FF 0%, #374BFF 52%, #4E60FF 100%)';

const ArrowUpRight: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" className={className}>
    <path
      d="M4.5 11.5L11.5 4.5M11.5 4.5H6M11.5 4.5V10"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const AdminOverviewBento: React.FC<AdminOverviewBentoProps> = ({
  clients,
  monthlyInvoices,
  telephonyLogs,
  leadRequests,
  systemHealth,
  totalRevenueByn,
  totalMinutesSpent,
  totalActiveClients,
  isDbConnected,
  isLoadingAdminData,
  onRefresh,
  onCreateClient,
  onOpenFirstSip,
  onOpenClientConfig,
  onNavigateTab,
  onCloseMonth,
}) => {
  const realTelephonyLogs = telephonyLogs.filter((l) => !l.isTest);
  const amdFilteredCount = realTelephonyLogs.filter((l) => l.status === 'amd_filtered').length;
  const pendingLeads = leadRequests.filter((l) => l.status !== 'converted' && l.status !== 'archived');
  const paidInvoices = monthlyInvoices.filter((i) => i.status === 'paid');
  const issuedInvoices = monthlyInvoices.filter((i) => i.status === 'issued' || i.status === 'overdue');
  const openInvoices = monthlyInvoices.filter((i) => i.status === 'open');
  const totalInvoicesCount = monthlyInvoices.length;
  const clientsWithoutDid = clients.filter((c) => !c.assignedDid);
  const pausedClients = clients.filter((c) => !c.isActive);
  const onlineSipClients = clients.filter(
    (c) => c.isActive && (Boolean(c.assignedDid?.trim()) || c.sipStatus === 'connected')
  ).length;

  // Invoice status bar percentages (minimum visible slice if > 0)
  const paidPct = totalInvoicesCount > 0 ? Math.round((paidInvoices.length / totalInvoicesCount) * 100) : 0;
  const issuedPct = totalInvoicesCount > 0 ? Math.round((issuedInvoices.length / totalInvoicesCount) * 100) : 0;
  const openPct = totalInvoicesCount > 0 ? Math.max(0, 100 - paidPct - issuedPct) : 0;

  // Top 3 clients by minutes / debt
  const topClients = [...clients]
    .sort((a, b) => (b.spentMinutesTotal || 0) - (a.spentMinutesTotal || 0) || (b.unpaidDebtByn || 0) - (a.unpaidDebtByn || 0))
    .slice(0, 3);

  // Chart series derived from invoices by period or top clients
  const chartBars = React.useMemo(() => {
    const byPeriod = new Map<string, { label: string; amount: number; count: number }>();
    for (const inv of monthlyInvoices) {
      const key = inv.periodYm || 'Текущий';
      const prev = byPeriod.get(key) || { label: key, amount: 0, count: 0 };
      prev.amount += inv.totalAmountByn || 0;
      prev.count += 1;
      byPeriod.set(key, prev);
    }
    const entries = Array.from(byPeriod.values()).sort((a, b) => a.label.localeCompare(b.label));
    if (entries.length >= 2) {
      return entries.slice(-4);
    }
    // Fallback to top 4 clients by debt/minutes so the visual chart always reflects real data
    const clientBars = clients.slice(0, 4).map((c) => ({
      label: c.companyName.slice(0, 10),
      amount: Math.max(c.unpaidDebtByn || 0, +(c.spentMinutesTotal * (c.ratePerMinute || 0.65)).toFixed(2)),
      count: Math.max(1, Math.round(c.spentMinutesTotal)),
    }));
    return clientBars.length > 0
      ? clientBars
      : [
          { label: 'Нед 1', amount: 0, count: 0 },
          { label: 'Нед 2', amount: 0, count: 0 },
          { label: 'Нед 3', amount: 0, count: 0 },
          { label: 'Нед 4', amount: 0, count: 0 },
        ];
  }, [monthlyInvoices, clients]);

  const maxBarAmount = Math.max(15, ...chartBars.map((b) => b.amount));
  const invoicesDueByn = monthlyInvoices
    .filter((i) => i.status !== 'paid')
    .reduce((sum, i) => sum + (i.remainingDueByn ?? 0), 0);
  const maxClientDebt = clients.reduce((max, c) => Math.max(max, c.unpaidDebtByn ?? 0), 0);
  const limitUtilizationPct = Math.min(100, Math.round((maxClientDebt / 100) * 100));

  const quickActions = [
    {
      label: 'Создать клиента',
      hint: 'Под ключ за 2 мин',
      icon: <UsersIcon size={20} />,
      primary: true,
      onClick: () => onCreateClient(),
    },
    {
      label: 'SIP-линия ВАТС',
      hint: 'Привязать DID / SIP',
      icon: <TelephonyIcon size={20} />,
      primary: false,
      onClick: onOpenFirstSip,
    },
    {
      label: 'Настроить бота',
      hint: 'Сценарий и голос',
      icon: <BotIcon size={20} />,
      primary: false,
      onClick: () => {
        if (clients.length === 1) onOpenClientConfig(clients[0]);
        else onNavigateTab('clients');
      },
    },
    {
      label: 'Счета и акты РБ',
      hint: 'Постоплата и PDF',
      icon: <DocumentTextIcon size={20} />,
      primary: false,
      onClick: () => onNavigateTab('billing'),
    },
    {
      label: 'Закрыть месяц',
      hint: 'Выставить счета',
      icon: <WalletIcon size={20} />,
      primary: false,
      onClick: onCloseMonth,
    },
    {
      label: 'Звонки и AMD',
      hint: 'Логи перехватов',
      icon: <ShieldCheckIcon size={20} />,
      primary: false,
      onClick: () => onNavigateTab('telephony'),
    },
  ];

  return (
    <div className="space-y-5">
      {/* Greeting Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-[24px] sm:text-[26px] font-bold tracking-[-0.03em] text-[#14141A] leading-tight">
            С возвращением!
          </h1>
          <p className="text-[13px] text-[#6B7280] mt-1">
            Сводка платформы Voxi.by: клиенты, перехваты, постоплата и инфраструктура РБ
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white hover:bg-[#F7F8FC] text-[#14141A] border border-[#E6E8F0] text-xs font-semibold shadow-[0_2px_8px_rgba(20,20,26,0.04)] transition-colors cursor-pointer"
          >
            <SettingsIcon size={15} className="text-[#2F44FF]" />
            <span>{isLoadingAdminData ? 'Обновление…' : 'Обновить сводку'}</span>
          </button>
        </div>
      </div>

      {/* 6-Tile Quick Actions Strip (Roomify Signature) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
        {quickActions.map((qa) => (
          <button
            key={qa.label}
            type="button"
            onClick={qa.onClick}
            style={qa.primary ? { backgroundImage: HATCH_DARK } : undefined}
            className={`group text-left rounded-[16px] p-4 flex flex-col items-center justify-center text-center gap-2 transition-all cursor-pointer ${
              qa.primary
                ? 'bg-[#14141A] hover:bg-[#1E1E28] text-white shadow-[0_14px_30px_-14px_rgba(20,20,26,0.55)]'
                : 'bg-white hover:bg-[#FBFCFF] text-[#14141A] border border-[#E6E8F0] hover:border-[#2F44FF]/35 shadow-[0_6px_20px_-12px_rgba(47,68,255,0.16)]'
            }`}
          >
            <span
              className={`w-9 h-9 rounded-[11px] flex items-center justify-center transition-transform group-hover:scale-105 ${
                qa.primary ? 'bg-white/12 text-white' : 'bg-[#F4F5FA] text-[#2F44FF] group-hover:bg-[#2F44FF] group-hover:text-white'
              }`}
            >
              {qa.icon}
            </span>
            <div>
              <div className="text-[12.5px] font-semibold leading-snug">{qa.label}</div>
              <div className={`text-[10.5px] mt-0.5 ${qa.primary ? 'text-white/65' : 'text-[#717684]'}`}>
                {qa.hint}
              </div>
            </div>
          </button>
        ))}
      </div>

      {/* Incoming Lead Requests Banner (if any pending) */}
      {pendingLeads.length > 0 && (
        <div className="rounded-[22px] bg-white border border-[#2F44FF]/25 p-5 shadow-[0_10px_28px_-18px_rgba(47,68,255,0.28)] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#2F44FF] animate-pulse" />
              <h2 className="text-[11.5px] font-bold uppercase tracking-[0.06em] text-[#14141A]">
                Новые заявки с сайта на подключение под ключ ({pendingLeads.length})
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('clients')}
              className="text-xs font-semibold text-[#2F44FF] hover:underline cursor-pointer"
            >
              Все клиенты →
            </button>
          </div>
          <div className="divide-y divide-[#ECEEF5]">
            {pendingLeads.slice(0, 4).map((lr) => (
              <div key={lr.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-semibold text-[#14141A]">
                    {lr.contactName}
                    {lr.companyName && lr.companyName !== lr.contactName ? (
                      <span className="font-normal text-[#525866]"> ({lr.companyName})</span>
                    ) : null}{' '}
                    <span className="text-[#2F44FF] font-mono ml-1">{lr.ownerPhone}</span>
                  </div>
                  <div className="text-[11px] text-[#6B7280]">
                    {lr.businessSphere}
                    {lr.contactChannel ? ` • ${lr.contactChannel === 'call' ? 'Звонок' : lr.contactChannel === 'viber' ? 'Viber' : 'Telegram'}` : ''}
                    {lr.telegramUsername ? ` (${lr.telegramUsername})` : ''}
                    {lr.unp ? ` • УНП ${lr.unp}` : ''} • {lr.createdAt}
                  </div>
                  {lr.commentOrLink ? (
                    <div className="text-[11px] text-[#525866] mt-0.5 break-all">
                      {lr.commentOrLink}
                    </div>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => onCreateClient(lr)}
                  className="px-3.5 py-1.5 rounded-full bg-[#14141A] hover:bg-[#2F44FF] text-white text-[11px] font-semibold transition-colors cursor-pointer shrink-0"
                >
                  Создать аккаунт →
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* BENTO ROW 1: Platform Efficiency (7 cols) + Activity & Presence (5 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left: Platform Efficiency */}
        <section className="xl:col-span-7 bg-white border border-[#E6E8F0] rounded-[22px] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[12px] font-bold uppercase tracking-[0.06em] text-[#14141A]">
              Эффективность платформы
            </h2>
            <div className="flex items-center gap-2 text-[11px]">
              <span className="px-3 py-1 rounded-full bg-[#F4F5FA] text-[#525866] font-medium border border-[#E6E8F0]">
                Единый тариф 0.65 BYN/мин
              </span>
              <span className="px-3 py-1 rounded-full bg-[#EEF0FF] text-[#2F44FF] font-semibold">
                Постоплата РБ
              </span>
            </div>
          </div>

          {/* 3 Inset KPI Sub-Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="relative overflow-hidden rounded-[16px] bg-[#F7F8FC] border border-[#ECEEF5] p-4">
              <div className="flex items-center justify-between text-[11.5px] text-[#6B7280] font-medium">
                <span>Выручка платформы</span>
                <WalletIcon size={20} className="text-[#2F44FF]/25 shrink-0" />
              </div>
              <div className="text-[26px] font-semibold tracking-[-0.03em] text-[#14141A] tabular-nums mt-2 leading-none">
                {totalRevenueByn.toFixed(2)} <span className="text-sm font-medium text-[#6B7280]">BYN</span>
              </div>
              <div className="mt-2.5 flex items-center gap-1.5">
                <span className="px-2 py-0.5 rounded-full bg-[#2F44FF] text-white text-[10px] font-semibold">
                  bePaid / ЕРИП / р/с
                </span>
              </div>
            </div>

            <div className="relative overflow-hidden rounded-[16px] bg-[#F7F8FC] border border-[#ECEEF5] p-4">
              <div className="flex items-center justify-between text-[11.5px] text-[#6B7280] font-medium">
                <span>Выговорено минут</span>
                <TelephonyIcon size={20} className="text-[#2F44FF]/25 shrink-0" />
              </div>
              <div className="text-[26px] font-semibold tracking-[-0.03em] text-[#14141A] tabular-nums mt-2 leading-none">
                {totalMinutesSpent.toFixed(1)} <span className="text-sm font-medium text-[#6B7280]">мин</span>
              </div>
              <div className="mt-2.5 flex items-center gap-1.5">
                <span className="px-2 py-0.5 rounded-full bg-[#14141A] text-white text-[10px] font-semibold">
                  0.65 BYN/мин
                </span>
              </div>
            </div>

            <div className="relative overflow-hidden rounded-[16px] bg-[#F7F8FC] border border-[#ECEEF5] p-4">
              <div className="flex items-center justify-between text-[11.5px] text-[#6B7280] font-medium">
                <span>Обработано звонков</span>
                <ShieldCheckIcon size={20} className="text-[#2F44FF]/25 shrink-0" />
              </div>
              <div className="text-[26px] font-semibold tracking-[-0.03em] text-[#14141A] tabular-nums mt-2 leading-none">
                {realTelephonyLogs.length}
              </div>
              <div className="mt-2.5 flex items-center gap-1.5">
                <span className="px-2 py-0.5 rounded-full bg-[#2F44FF] text-white text-[10px] font-semibold">
                  {amdFilteredCount} AMD отсечено
                </span>
              </div>
            </div>
          </div>

          {/* 2-Column Split: Electric-Blue Top Clients Card + White Infrastructure Status Card */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {/* Electric-Blue Ranking Card (Roomify Signature) */}
            <div
              style={{ backgroundColor: '#2F44FF', backgroundImage: HATCH_BLUE_CARD }}
              className="rounded-[18px] bg-[#2F44FF] text-white p-4 flex flex-col justify-between gap-3 shadow-[0_14px_30px_-18px_rgba(47,68,255,0.75)]"
            >
              <div className="flex items-center justify-between">
                <div className="text-[13px] font-semibold tracking-tight">Рейтинг клиентов</div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('clients')}
                  aria-label="Перейти к клиентам"
                  className="w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer"
                >
                  <ArrowUpRight />
                </button>
              </div>

              <div className="space-y-2">
                {topClients.length === 0 ? (
                  <div className="text-xs text-white/75 py-4 text-center">
                    Клиенты появятся после подключения
                  </div>
                ) : (
                  topClients.map((client, idx) => (
                    <button
                      key={client.id}
                      type="button"
                      onClick={() => onOpenClientConfig(client)}
                      className="w-full text-left flex items-center justify-between gap-2 px-2.5 py-2 rounded-[12px] bg-white/10 hover:bg-white/18 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-[11px] font-mono text-white/65 shrink-0">
                          0{idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="text-[12px] font-semibold truncate">{client.companyName}</div>
                          <div className="text-[10px] text-white/70 truncate">
                            {client.businessSphere || client.city || 'Клиент Voxi.by'}
                          </div>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-white/15 text-[10px] font-mono font-semibold whitespace-nowrap shrink-0">
                        {client.spentMinutesTotal.toFixed(1)} мин
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>

            {/* White/Tinted Belarus Infrastructure Card */}
            <div className="rounded-[18px] bg-[#F7F8FC] border border-[#ECEEF5] p-4 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-[13px] font-semibold text-[#14141A] whitespace-nowrap">Инфраструктура РБ</div>
                <span
                  title={
                    isDbConnected
                      ? 'БД подключена (онлайн)'
                      : isLoadingAdminData
                      ? 'Подключение к БД…'
                      : 'Нет связи с БД /api/db'
                  }
                  className={`text-[10px] px-2.5 py-0.5 rounded-full font-semibold border whitespace-nowrap shrink-0 ${
                    isDbConnected
                      ? 'bg-[#E7F8EE] text-[#16804A] border-[#16804A]/20'
                      : isLoadingAdminData
                      ? 'bg-[#FEF3DC] text-[#B26A00] border-[#B26A00]/20'
                      : 'bg-rose-50 text-rose-700 border-rose-300'
                  }`}
                >
                  {isDbConnected ? 'БД онлайн' : isLoadingAdminData ? 'Подключение…' : 'Нет связи'}
                </span>
              </div>

              <div className="space-y-2 text-xs">
                {[
                  {
                    name: 'ISPmanager MySQL (hoster.by)',
                    desc: isDbConnected ? 'Подключение активно' : isLoadingAdminData ? 'Подключение…' : 'Нет подключения',
                    state: isDbConnected ? 'ok' : isLoadingAdminData ? 'warn' : 'err',
                  },
                  {
                    name: 'Yandex AI Studio (Realtime / GPT)',
                    desc: systemHealth?.yandexAiConfigured ? 'Ключи активны' : 'Проверьте YANDEX_API_KEY в .env',
                    state: systemHealth ? (systemHealth.yandexAiConfigured ? 'ok' : 'err') : 'warn',
                  },
                  {
                    name: 'bePaid РБ (ЕРИП / Карты)',
                    desc: !systemHealth
                      ? 'Проверка…'
                      : !systemHealth.bepaidConfigured
                      ? 'Не настроен в .env'
                      : systemHealth.bepaidTestMode
                      ? 'Тестовый режим (BEPAID_TEST_MODE=true)'
                      : systemHealth.bepaidEripLive
                      ? 'Боевой режим + ЕРИП'
                      : 'Боевой режим (карты)',
                    state: !systemHealth
                      ? 'warn'
                      : !systemHealth.bepaidConfigured
                      ? 'err'
                      : systemHealth.bepaidTestMode
                      ? 'warn'
                      : 'ok',
                  },
                  {
                    name: 'Voximplant.ru (SIP ВАТС)',
                    desc: systemHealth?.voximplantConfigured ? 'API-ключи подключены' : 'Проверьте VOXIMPLANT_* в .env',
                    state: systemHealth ? (systemHealth.voximplantConfigured ? 'ok' : 'err') : 'warn',
                  },
                ].map((srv) => (
                  <button
                    key={srv.name}
                    type="button"
                    onClick={() => onNavigateTab('settings')}
                    className="w-full text-left flex items-center justify-between gap-2 px-3 py-2 rounded-[12px] bg-white hover:bg-[#FBFCFF] border border-[#ECEEF5] transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-[11.5px] font-semibold text-[#14141A] truncate">{srv.name}</div>
                      <div className="text-[10px] text-[#717684] truncate">{srv.desc}</div>
                    </div>
                    <span
                      className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                        srv.state === 'ok'
                          ? 'bg-[#22C55E]'
                          : srv.state === 'warn'
                          ? 'bg-amber-400'
                          : 'bg-rose-500'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Right: Activity & Live Presence */}
        <section className="xl:col-span-5 bg-white border border-[#E6E8F0] rounded-[22px] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[12px] font-bold uppercase tracking-[0.06em] text-[#14141A]">
                Активность
              </h2>
              <button
                type="button"
                onClick={() => onNavigateTab('telephony')}
                className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[#525866] hover:text-[#14141A] cursor-pointer"
              >
                <span>Смотреть все</span>
                <span className="w-6 h-6 rounded-full bg-[#14141A] text-white flex items-center justify-center">
                  <ArrowUpRight className="w-3 h-3" />
                </span>
              </button>
            </div>

            {/* 3 Role/Presence Mini-Cards (Ink Black + Electric Blue + Pure White) */}
            <div className="grid grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => onNavigateTab('clients')}
                style={{ backgroundImage: HATCH_DARK }}
                className="text-left rounded-[14px] bg-[#14141A] text-white p-3 transition-transform hover:-translate-y-0.5 cursor-pointer"
              >
                <div className="text-[11px] font-semibold text-white/90">
                  На линии · {onlineSipClients}
                </div>
                <div className="mt-1.5 flex items-center gap-1.5 text-[10px] text-white/70">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E]" />
                  <span>из {clients.length} комп.</span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onNavigateTab('clients')}
                style={{ backgroundColor: '#2F44FF', backgroundImage: HATCH_BLUE_CARD }}
                className="text-left rounded-[14px] bg-[#2F44FF] text-white p-3 transition-transform hover:-translate-y-0.5 cursor-pointer"
              >
                <div className="text-[11px] font-semibold text-white">
                  Заявки · {pendingLeads.length}
                </div>
                <div className="mt-1.5 flex items-center gap-1.5 text-[10px] text-white/80">
                  <span className="w-1.5 h-1.5 rounded-full bg-white" />
                  <span>под ключ</span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onNavigateTab('billing')}
                className="text-left rounded-[14px] bg-[#F7F8FC] border border-[#E6E8F0] text-[#14141A] p-3 transition-transform hover:-translate-y-0.5 cursor-pointer"
              >
                <div className="text-[11px] font-semibold">
                  Счета · {issuedInvoices.length + openInvoices.length}
                </div>
                <div className="mt-1.5 flex items-center gap-1.5 text-[10px] text-[#6B7280]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#2F44FF]" />
                  <span>к оплате</span>
                </div>
              </button>
            </div>

            {/* 4-Row Recent Calls Stream */}
            <div className="divide-y divide-[#ECEEF5]">
              {telephonyLogs.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#717684]">
                  Перехваченных звонков пока нет
                </div>
              ) : (
                telephonyLogs.slice(0, 4).map((log, i) => {
                  const initials = (log.companyName || 'VX')
                    .replace(/ООО|ИП|«|»|"/g, '')
                    .trim()
                    .slice(0, 2)
                    .toUpperCase();
                  const avatarPalette = [
                    'bg-[#2F44FF] text-white',
                    'bg-[#14141A] text-white',
                    'bg-[#E7F8EE] text-[#16804A]',
                    'bg-[#EEF0FF] text-[#2F44FF]',
                  ][i % 4];
                  return (
                    <div key={log.id} className="py-2.5 flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span
                          className={`w-8 h-8 rounded-full flex items-center justify-center text-[10.5px] font-bold shrink-0 ${avatarPalette}`}
                        >
                          {initials || 'VX'}
                        </span>
                        <div className="min-w-0">
                          <div className="text-[12px] font-semibold text-[#14141A] truncate">
                            {log.companyName}{' '}
                            <span className="font-normal text-[#6B7280]">· {log.callerPhone}</span>
                          </div>
                          <div className="text-[11px] text-[#6B7280] line-clamp-1 mt-0.5">
                            {log.transcriptSnippet}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[10.5px] font-mono text-[#717684]">{log.timestamp}</span>
                        <button
                          type="button"
                          onClick={() => onNavigateTab('telephony')}
                          aria-label="Открыть звонок"
                          className="w-6 h-6 rounded-full bg-[#F4F5FA] hover:bg-[#14141A] text-[#525866] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <ArrowUpRight className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </section>
      </div>

      {/* BENTO ROW 2: Revenue & Load Chart (5 cols) + Status & Attention (4 cols) + Platform Plan Card (3 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left: Revenue & Postpaid Demand Chart */}
        <section className="xl:col-span-5 bg-white border border-[#E6E8F0] rounded-[22px] p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[12px] font-bold uppercase tracking-[0.06em] text-[#14141A]">
              Выручка и нагрузка
            </h2>
            <span className="px-3 py-1 rounded-full bg-[#F4F5FA] border border-[#E6E8F0] text-[11px] font-medium text-[#525866]">
              Биллинг РБ
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <div className="text-[10.5px] text-[#717684]">Выручка</div>
              <div className="text-[16px] font-bold text-[#14141A] tabular-nums mt-0.5">
                {totalRevenueByn.toFixed(2)}
              </div>
              <span className="inline-block mt-1 px-1.5 py-0.5 rounded-full bg-[#2F44FF] text-white text-[9.5px] font-semibold">
                BYN
              </span>
            </div>
            <div>
              <div className="text-[10.5px] text-[#717684]">К оплате</div>
              <div className="text-[16px] font-bold text-[#14141A] tabular-nums mt-0.5">
                {invoicesDueByn.toFixed(2)}
              </div>
              <span className="text-[10px] text-[#6B7280]">BYN по счетам</span>
            </div>
            <div>
              <div className="text-[10.5px] text-[#717684]">Счетов</div>
              <div className="text-[16px] font-bold text-[#14141A] tabular-nums mt-0.5">
                {totalInvoicesCount}
              </div>
              <span className="text-[10px] text-[#6B7280]">{paidInvoices.length} опл.</span>
            </div>
            <div>
              <div className="text-[10.5px] text-[#717684]">Лимит</div>
              <div className="text-[16px] font-bold text-[#14141A] tabular-nums mt-0.5">
                100 BYN
              </div>
              <span className="text-[10px] text-[#6B7280]">авто-пауза</span>
            </div>
          </div>

          {/* Pure SVG Dual-Axis Bar + Trend Line Chart (Roomify Style) */}
          <div className="rounded-[16px] bg-[#F7F8FC] border border-[#ECEEF5] p-3.5">
            <svg viewBox="0 0 360 132" className="w-full h-[132px] overflow-visible" role="img" aria-label="График начислений по периодам">
              {[24, 56, 88].map((y) => (
                <line key={y} x1="8" y1={y} x2="352" y2={y} stroke="#E6E8F0" strokeDasharray="3 3" strokeWidth="1" />
              ))}
              {chartBars.map((bar, idx) => {
                const slotW = 340 / Math.max(chartBars.length, 1);
                const barW = Math.min(44, slotW * 0.52);
                const cx = 10 + slotW * idx + slotW / 2;
                const h = Math.max(12, Math.round((bar.amount / maxBarAmount) * 76));
                const y = 104 - h;
                return (
                  <g key={`${bar.label}-${idx}`}>
                    <rect
                      x={cx - barW / 2}
                      y={y}
                      width={barW}
                      height={h}
                      rx="7"
                      fill="#2F44FF"
                      fillOpacity={0.82 + idx * 0.05}
                    />
                    <text
                      x={cx}
                      y={y - 6}
                      textAnchor="middle"
                      fontSize="9.5"
                      fontWeight="600"
                      fill="#14141A"
                    >
                      {bar.amount.toFixed(0)} BYN
                    </text>
                    <text
                      x={cx}
                      y="122"
                      textAnchor="middle"
                      fontSize="9.5"
                      fill="#6B7280"
                    >
                      {bar.label}
                    </text>
                  </g>
                );
              })}
              {/* Smooth dark charcoal trend polyline */}
              {chartBars.length >= 2 && (
                <>
                  <polyline
                    fill="none"
                    stroke="#14141A"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={chartBars
                      .map((bar, idx) => {
                        const slotW = 340 / chartBars.length;
                        const cx = 10 + slotW * idx + slotW / 2;
                        const h = Math.max(12, Math.round((bar.amount / maxBarAmount) * 76));
                        return `${cx},${104 - h}`;
                      })
                      .join(' ')}
                  />
                  {chartBars.map((bar, idx) => {
                    const slotW = 340 / chartBars.length;
                    const cx = 10 + slotW * idx + slotW / 2;
                    const h = Math.max(12, Math.round((bar.amount / maxBarAmount) * 76));
                    return (
                      <circle
                        key={`pt-${idx}`}
                        cx={cx}
                        cy={104 - h}
                        r="3.5"
                        fill="#FFFFFF"
                        stroke="#14141A"
                        strokeWidth="2"
                      />
                    );
                  })}
                </>
              )}
            </svg>
          </div>
        </section>

        {/* Middle: Stacked Invoice Status + Needs Attention */}
        <div className="xl:col-span-4 flex flex-col gap-5">
          {/* Card 1: Invoice Status Segmented Bar */}
          <section className="bg-white border border-[#E6E8F0] rounded-[22px] p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-[12px] font-bold uppercase tracking-[0.06em] text-[#14141A]">
                  Статус счетов
                </h2>
                <p className="text-[11px] text-[#717684]">Ежемесячная постоплата клиентов</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('billing')}
                aria-label="Перейти к счетам"
                className="w-7 h-7 rounded-full bg-[#F4F5FA] hover:bg-[#14141A] text-[#525866] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <ArrowUpRight />
              </button>
            </div>

            {/* Segmented Horizontal Bar */}
            <div className="h-7 w-full rounded-[10px] overflow-hidden flex gap-1 bg-[#F4F5FA]">
              {totalInvoicesCount === 0 ? (
                <div className="w-full flex items-center justify-center text-[10.5px] text-[#717684]">
                  Нет счетов
                </div>
              ) : (
                <>
                  {paidPct > 0 && (
                    <div
                      style={{ width: `${paidPct}%` }}
                      className="bg-[#14141A] text-white text-[10px] font-bold flex items-center justify-center rounded-[8px] min-w-[28px]"
                    >
                      {paidPct}%
                    </div>
                  )}
                  {issuedPct > 0 && (
                    <div
                      style={{ width: `${issuedPct}%` }}
                      className="bg-[#2F44FF] text-white text-[10px] font-bold flex items-center justify-center rounded-[8px] min-w-[28px]"
                    >
                      {issuedPct}%
                    </div>
                  )}
                  {openPct > 0 && (
                    <div
                      style={{ width: `${openPct}%` }}
                      className="bg-[#D9DDF2] text-[#14141A] text-[10px] font-bold flex items-center justify-center rounded-[8px] min-w-[28px]"
                    >
                      {openPct}%
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1">
              <div>
                <div className="flex items-center gap-1.5 text-[10.5px] text-[#6B7280]">
                  <span className="w-2 h-2 rounded-full bg-[#14141A]" />
                  <span>Оплачены</span>
                </div>
                <div className="text-[17px] font-bold text-[#14141A] tabular-nums mt-0.5">
                  {paidInvoices.length}
                </div>
              </div>
              <div>
                <div className="flex items-center gap-1.5 text-[10.5px] text-[#6B7280]">
                  <span className="w-2 h-2 rounded-full bg-[#2F44FF]" />
                  <span>Выставлены</span>
                </div>
                <div className="text-[17px] font-bold text-[#14141A] tabular-nums mt-0.5">
                  {issuedInvoices.length}
                </div>
              </div>
              <div>
                <div className="flex items-center gap-1.5 text-[10.5px] text-[#6B7280]">
                  <span className="w-2 h-2 rounded-full bg-[#D9DDF2]" />
                  <span>Открыты</span>
                </div>
                <div className="text-[17px] font-bold text-[#14141A] tabular-nums mt-0.5">
                  {openInvoices.length}
                </div>
              </div>
            </div>
          </section>

          {/* Card 2: Needs Attention */}
          <section className="bg-white border border-[#E6E8F0] rounded-[22px] p-5 space-y-3 flex-1">
            <h2 className="text-[12px] font-bold uppercase tracking-[0.06em] text-[#14141A]">
              Требует внимания
            </h2>

            <div className="space-y-2">
              {[
                {
                  count: issuedInvoices.length,
                  title: 'Ожидают оплаты',
                  sub: 'Выставленные счета постоплаты',
                  chip: 'bg-[#FEF3DC] text-[#B26A00]',
                  onClick: () => onNavigateTab('billing'),
                },
                {
                  count: clientsWithoutDid.length,
                  title: 'Без SIP-линии / DID',
                  sub: 'Нужно закрепить SIP-номер',
                  chip: 'bg-rose-50 text-rose-700',
                  onClick: () => onNavigateTab('clients'),
                },
                {
                  count: pausedClients.length + pendingLeads.length,
                  title: 'На паузе и новые заявки',
                  sub: `${pausedClients.length} пауза • ${pendingLeads.length} заявок`,
                  chip: 'bg-[#F4F5FA] text-[#525866]',
                  onClick: () => onNavigateTab('clients'),
                },
              ].map((item) => (
                <button
                  key={item.title}
                  type="button"
                  onClick={item.onClick}
                  className="w-full text-left flex items-center justify-between gap-2.5 p-2 rounded-[12px] hover:bg-[#F7F8FC] transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-7 h-7 rounded-[9px] text-[12px] font-bold font-mono flex items-center justify-center shrink-0 ${item.chip}`}
                    >
                      {item.count}
                    </span>
                    <div className="min-w-0">
                      <div className="text-[12px] font-semibold text-[#14141A] truncate">{item.title}</div>
                      <div className="text-[10.5px] text-[#717684] truncate">{item.sub}</div>
                    </div>
                  </div>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#717684] shrink-0" />
                </button>
              ))}
            </div>
          </section>
        </div>

        {/* Right: Full-Height Electric-Blue Platform Plan Card (Roomify 'МІЙ ТАРИФ') */}
        <section
          style={{ backgroundColor: '#2F44FF', backgroundImage: HATCH_BLUE_TALL }}
          className="xl:col-span-3 rounded-[22px] bg-[#2F44FF] text-white p-5 flex flex-col justify-between gap-5 shadow-[0_18px_40px_-20px_rgba(47,68,255,0.65)]"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[11px] font-bold uppercase tracking-[0.05em] text-white/90 whitespace-nowrap">
                Тариф платформы
              </h2>
              <button
                type="button"
                onClick={() => onNavigateTab('settings')}
                className="text-[11px] font-semibold text-white/85 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                Детали →
              </button>
            </div>

            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/15 backdrop-blur-xs text-[11px] font-semibold whitespace-nowrap">
              <span>✦</span>
              <span>0.65 BYN/мин · Постоплата</span>
            </div>

            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between text-[11.5px]">
                <span className="text-white/85">Защитный лимит</span>
                <span className="font-mono font-bold">
                  {maxClientDebt.toFixed(0)} / 100 BYN
                </span>
              </div>
              <div className="h-2 rounded-full bg-white/20 overflow-hidden">
                <div
                  style={{ width: `${Math.max(8, limitUtilizationPct)}%` }}
                  className="h-full rounded-full bg-white transition-all"
                />
              </div>
              <div className="text-[10.5px] text-white/70">
                Авто-пауза + SMS-ссылка bePaid при достижении 100 BYN
              </div>
            </div>
          </div>

          <div className="rounded-[16px] bg-white/12 border border-white/15 p-3.5 space-y-1.5">
            <div className="text-[10.5px] font-bold uppercase tracking-[0.05em]">
              0 BYN АБОНПЛАТА · 99-З РБ
            </div>
            <p className="text-[11px] text-white/80 leading-relaxed">
              Потолок диалога 5 мин (300 сек), антиспам 5 зв/час. Оператор: ИП Беляков К. О. (УНП 193991846).
            </p>
          </div>
        </section>
      </div>
    </div>
  );
};
