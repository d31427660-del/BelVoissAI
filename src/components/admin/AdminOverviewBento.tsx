import React from 'react';
import {
  UsersGroupTwoRoundedIcon as UsersIcon,
  WalletMoneyIcon as WalletIcon,
  PhoneCallingRoundedIcon as TelephonyIcon,
  ShieldCheckIcon,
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

const HATCH_BLUE_CARD =
  'repeating-linear-gradient(-45deg, rgba(255,255,255,0.08) 0px, rgba(255,255,255,0.08) 5px, transparent 5px, transparent 11px), linear-gradient(135deg, #2F44FF 0%, #4658FF 100%)';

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
  const recentCalls = realTelephonyLogs.length > 0 ? realTelephonyLogs : telephonyLogs;
  const amdFilteredCount = realTelephonyLogs.filter((l) => l.status === 'amd_filtered').length;
  const pendingLeads = leadRequests.filter((l) => l.status !== 'converted' && l.status !== 'archived');
  const paidInvoices = monthlyInvoices.filter((i) => i.status === 'paid');
  const overdueInvoices = monthlyInvoices.filter((i) => i.status === 'overdue');
  const issuedInvoices = monthlyInvoices.filter((i) => i.status === 'issued' || i.status === 'overdue');
  const openInvoices = monthlyInvoices.filter((i) => i.status === 'open');
  const totalInvoicesCount = monthlyInvoices.length;
  const clientsWithoutDid = clients.filter((c) => !c.assignedDid);
  const pausedClients = clients.filter((c) => !c.isActive);
  const nearLimitClients = clients.filter((c) => (c.unpaidDebtByn ?? 0) >= 80);
  const onlineSipClients = clients.filter(
    (c) => c.isActive && (Boolean(c.assignedDid?.trim()) || c.sipStatus === 'connected')
  ).length;

  const paidPct = totalInvoicesCount > 0 ? Math.round((paidInvoices.length / totalInvoicesCount) * 100) : 0;
  const issuedPct = totalInvoicesCount > 0 ? Math.round((issuedInvoices.length / totalInvoicesCount) * 100) : 0;
  const openPct = totalInvoicesCount > 0 ? Math.max(0, 100 - paidPct - issuedPct) : 0;

  const topClients = [...clients]
    .sort((a, b) => (b.spentMinutesTotal || 0) - (a.spentMinutesTotal || 0) || (b.unpaidDebtByn || 0) - (a.unpaidDebtByn || 0))
    .slice(0, 3);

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
      return entries.slice(-6);
    }
    const clientBars = clients.slice(0, 5).map((c) => ({
      label: c.companyName.slice(0, 11),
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

  // Surface a compact alert strip ONLY when a production integration needs attention
  const healthWarnings: string[] = [];
  if (systemHealth) {
    if (!systemHealth.yandexAiConfigured) healthWarnings.push('Yandex AI');
    if (!systemHealth.bepaidConfigured) healthWarnings.push('bePaid не настроен');
    else if (systemHealth.bepaidTestMode) healthWarnings.push('bePaid в тест-режиме');
    if (!systemHealth.voximplantConfigured) healthWarnings.push('Voximplant');
    if (!systemHealth.voiceWebhookSecretConfigured) healthWarnings.push('VOICE_WEBHOOK_SECRET');
    if (!systemHealth.cronSecretConfigured) healthWarnings.push('CRON_SECRET');
  }

  return (
    <div className="space-y-5">
      {/* Header Row with Compact Operational Actions */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-[24px] sm:text-[26px] font-bold tracking-[-0.03em] text-[#14141A] leading-tight">
            Сводка платформы
          </h1>
          <p className="text-[13px] text-[#6B7280] mt-1">
            Ключевые метрики, входящие заявки, звонки и постоплата Voxi.by
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {clientsWithoutDid.length > 0 && (
            <button
              type="button"
              onClick={onOpenFirstSip}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#EEF0FF] hover:bg-[#dfe3ff] text-[#2F44FF] text-xs font-semibold transition-colors cursor-pointer"
            >
              <TelephonyIcon size={14} />
              <span>Привязать SIP ({clientsWithoutDid.length})</span>
            </button>
          )}
          <button
            type="button"
            onClick={onCloseMonth}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white hover:bg-[#F7F8FC] text-[#14141A] border border-[#E6E8F0] text-xs font-semibold transition-colors cursor-pointer"
          >
            <WalletIcon size={14} className="text-[#525866]" />
            <span>Закрыть месяц</span>
          </button>
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white hover:bg-[#F7F8FC] text-[#14141A] border border-[#E6E8F0] text-xs font-semibold shadow-[0_2px_8px_rgba(20,20,26,0.04)] transition-colors cursor-pointer"
          >
            <SettingsIcon size={14} className="text-[#2F44FF]" />
            <span>{isLoadingAdminData ? 'Обновление…' : 'Обновить'}</span>
          </button>
        </div>
      </div>

      {/* Conditional Production Health Alert (only rendered when something needs setup) */}
      {isDbConnected && healthWarnings.length > 0 && (
        <div className="rounded-[18px] bg-[#FEF9EC] border border-[#F5D68E] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-[#854D0E]">
            <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
            <span className="font-semibold">Требует настройки в .env:</span>
            <div className="flex flex-wrap items-center gap-1.5">
              {healthWarnings.map((w) => (
                <span
                  key={w}
                  className="px-2 py-0.5 rounded-full bg-white/90 border border-[#F5D68E] font-mono text-[10.5px] font-semibold text-[#92400E]"
                >
                  {w}
                </span>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('settings')}
            className="text-xs font-semibold text-[#92400E] hover:text-[#14141A] underline underline-offset-2 cursor-pointer shrink-0"
          >
            Открыть чеклист →
          </button>
        </div>
      )}

      {/* Incoming Lead Requests Banner (only when pending leads exist) */}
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
              Все заявки →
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
                  className="px-3.5 py-1.5 rounded-full bg-[#14141A] hover:bg-[#2F44FF] text-white text-[11px] font-semibold transition-colors cursor-pointer shrink-0 self-start sm:self-auto"
                >
                  Создать аккаунт →
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Single Unified 4-KPI Row (Zero Duplication) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigateTab('billing')}
          className="text-left rounded-[20px] bg-white hover:bg-[#FBFCFF] border border-[#E6E8F0] hover:border-[#2F44FF]/35 p-5 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[12px] text-[#6B7280] font-medium">
            <span>Выручка платформы</span>
            <WalletIcon size={20} className="text-[#2F44FF]/30 shrink-0" />
          </div>
          <div className="text-[28px] font-bold tracking-[-0.03em] text-[#14141A] tabular-nums mt-2 leading-none">
            {totalRevenueByn.toFixed(2)} <span className="text-sm font-medium text-[#6B7280]">BYN</span>
          </div>
          <div className="mt-3 text-[11px] text-[#6B7280]">
            bePaid / ЕРИП / безнал р/с
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('billing')}
          className="text-left rounded-[20px] bg-white hover:bg-[#FBFCFF] border border-[#E6E8F0] hover:border-[#2F44FF]/35 p-5 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[12px] text-[#6B7280] font-medium">
            <span>К оплате по счетам</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                overdueInvoices.length > 0
                  ? 'bg-rose-50 text-rose-700'
                  : 'bg-[#EEF0FF] text-[#2F44FF]'
              }`}
            >
              {overdueInvoices.length > 0 ? `${overdueInvoices.length} просроч.` : `${issuedInvoices.length + openInvoices.length} активн.`}
            </span>
          </div>
          <div className="text-[28px] font-bold tracking-[-0.03em] text-[#14141A] tabular-nums mt-2 leading-none">
            {invoicesDueByn.toFixed(2)} <span className="text-sm font-medium text-[#6B7280]">BYN</span>
          </div>
          <div className="mt-3 text-[11px] text-[#6B7280]">
            {issuedInvoices.length} выст. · {openInvoices.length} откр.
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('clients')}
          className="text-left rounded-[20px] bg-white hover:bg-[#FBFCFF] border border-[#E6E8F0] hover:border-[#2F44FF]/35 p-5 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[12px] text-[#6B7280] font-medium">
            <span>SIP-линии на связи</span>
            <UsersIcon size={20} className="text-[#2F44FF]/30 shrink-0" />
          </div>
          <div className="text-[28px] font-bold tracking-[-0.03em] text-[#14141A] tabular-nums mt-2 leading-none">
            {onlineSipClients} <span className="text-base font-medium text-[#6B7280]">/ {clients.length}</span>
          </div>
          <div className="mt-3 text-[11px] text-[#6B7280]">
            Активных ботов: {totalActiveClients} · на паузе: {pausedClients.length}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('telephony')}
          className="text-left rounded-[20px] bg-white hover:bg-[#FBFCFF] border border-[#E6E8F0] hover:border-[#2F44FF]/35 p-5 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[12px] text-[#6B7280] font-medium">
            <span>Реальные звонки</span>
            <ShieldCheckIcon size={20} className="text-[#2F44FF]/30 shrink-0" />
          </div>
          <div className="text-[28px] font-bold tracking-[-0.03em] text-[#14141A] tabular-nums mt-2 leading-none">
            {realTelephonyLogs.length}
          </div>
          <div className="mt-3 text-[11px] text-[#6B7280]">
            {totalMinutesSpent.toFixed(1)} мин · {amdFilteredCount} AMD отсечено
          </div>
        </button>
      </div>

      {/* BENTO ROW 1: Needs Attention + Top Clients (5 cols) | Recent Calls Stream (7 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-5 flex flex-col gap-5">
          {/* Needs Attention */}
          <section className="bg-white border border-[#E6E8F0] rounded-[22px] p-5 space-y-3">
            <h2 className="text-[12px] font-bold uppercase tracking-[0.06em] text-[#14141A]">
              Требует внимания
            </h2>

            <div className="space-y-1.5">
              {[
                {
                  count: issuedInvoices.length,
                  title: 'Ожидают оплаты',
                  sub: overdueInvoices.length > 0
                    ? `Из них просрочено: ${overdueInvoices.length}`
                    : 'Выставленные счета постоплаты',
                  chip: overdueInvoices.length > 0 ? 'bg-rose-50 text-rose-700' : 'bg-[#FEF3DC] text-[#B26A00]',
                  onClick: () => onNavigateTab('billing'),
                },
                {
                  count: nearLimitClients.length,
                  title: 'Приближаются к лимиту 100 BYN',
                  sub: nearLimitClients.length > 0
                    ? `${nearLimitClients[0].companyName} (${(nearLimitClients[0].unpaidDebtByn ?? 0).toFixed(0)} BYN)`
                    : 'Нет клиентов с долгом ≥ 80 BYN',
                  chip: nearLimitClients.length > 0 ? 'bg-rose-50 text-rose-700' : 'bg-[#F4F5FA] text-[#525866]',
                  onClick: () => onNavigateTab('clients'),
                },
                {
                  count: clientsWithoutDid.length,
                  title: 'Без SIP-линии / DID',
                  sub: 'Нужно закрепить SIP-номер ВАТС',
                  chip: clientsWithoutDid.length > 0 ? 'bg-[#EEF0FF] text-[#2F44FF]' : 'bg-[#F4F5FA] text-[#525866]',
                  onClick: clientsWithoutDid.length > 0 ? onOpenFirstSip : () => onNavigateTab('clients'),
                },
                {
                  count: pausedClients.length,
                  title: 'Клиенты на паузе',
                  sub: 'Приём звонков временно остановлен',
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

          {/* Top Clients Card */}
          <div
            style={{ backgroundColor: '#2F44FF', backgroundImage: HATCH_BLUE_CARD }}
            className="rounded-[22px] bg-[#2F44FF] text-white p-5 flex flex-col justify-between gap-3 shadow-[0_14px_30px_-18px_rgba(47,68,255,0.75)] flex-1"
          >
            <div className="flex items-center justify-between">
              <div className="text-[12px] font-bold uppercase tracking-[0.06em] text-white/90">
                Активные клиенты по минутам
              </div>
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
                    className="w-full text-left flex items-center justify-between gap-2 px-3 py-2 rounded-[12px] bg-white/10 hover:bg-white/18 transition-colors cursor-pointer"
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
        </div>

        {/* Right: Recent Calls Stream (7 cols) */}
        <section className="xl:col-span-7 bg-white border border-[#E6E8F0] rounded-[22px] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-[12px] font-bold uppercase tracking-[0.06em] text-[#14141A]">
                  Последние перехваченные звонки
                </h2>
                <p className="text-[11px] text-[#717684] mt-0.5">
                  {realTelephonyLogs.length > 0
                    ? 'Живой поток реальных вызовов по всем компаниям'
                    : 'Реальных вызовов пока нет — показаны последние тесты'}
                </p>
              </div>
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

            <div className="divide-y divide-[#ECEEF5]">
              {recentCalls.length === 0 ? (
                <div className="py-12 text-center text-xs text-[#717684]">
                  Перехваченных звонков пока нет
                </div>
              ) : (
                recentCalls.slice(0, 6).map((log, i) => {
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
                    <div key={log.id} className="py-3 flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <span
                          className={`w-8 h-8 rounded-full flex items-center justify-center text-[10.5px] font-bold shrink-0 ${avatarPalette}`}
                        >
                          {initials || 'VX'}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 text-[12px] font-semibold text-[#14141A]">
                            <span className="truncate">{log.companyName}</span>
                            <span className="font-normal text-[#6B7280] font-mono text-[11px]">· {log.callerPhone}</span>
                            {log.isTest && (
                              <span className="px-1.5 py-0.5 rounded-full bg-[#F4F5FA] text-[#6B7280] text-[9.5px] font-semibold">
                                Тест
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#6B7280] line-clamp-1 mt-0.5">
                            {log.transcriptSnippet}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <div className="text-right">
                          <div className="text-[11px] font-mono font-semibold text-[#14141A] tabular-nums">
                            {log.durationSeconds} сек
                          </div>
                          <div className="text-[10px] font-mono text-[#717684]">{log.timestamp}</div>
                        </div>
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

      {/* BENTO ROW 2: Monthly Charges Chart (7 cols) + Invoice Status Breakdown (5 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <section className="xl:col-span-7 bg-white border border-[#E6E8F0] rounded-[22px] p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[12px] font-bold uppercase tracking-[0.06em] text-[#14141A]">
                Динамика начислений (BYN)
              </h2>
              <p className="text-[11px] text-[#717684] mt-0.5">
                По расчётным периодам или активным компаниям
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('billing')}
              className="text-xs font-semibold text-[#2F44FF] hover:underline cursor-pointer"
            >
              Финансы и акты →
            </button>
          </div>

          <div className="rounded-[16px] bg-[#F7F8FC] border border-[#ECEEF5] p-4">
            <svg viewBox="0 0 420 136" className="w-full h-[136px] overflow-visible" role="img" aria-label="График начислений по периодам">
              {[24, 56, 88].map((y) => (
                <line key={y} x1="8" y1={y} x2="412" y2={y} stroke="#E6E8F0" strokeDasharray="3 3" strokeWidth="1" />
              ))}
              {chartBars.map((bar, idx) => {
                const slotW = 400 / Math.max(chartBars.length, 1);
                const barW = Math.min(48, slotW * 0.5);
                const cx = 10 + slotW * idx + slotW / 2;
                const h = Math.max(12, Math.round((bar.amount / maxBarAmount) * 78));
                const y = 106 - h;
                return (
                  <g key={`${bar.label}-${idx}`}>
                    <rect
                      x={cx - barW / 2}
                      y={y}
                      width={barW}
                      height={h}
                      rx="7"
                      fill="#2F44FF"
                      fillOpacity={0.82 + idx * 0.03}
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
                      y="124"
                      textAnchor="middle"
                      fontSize="9.5"
                      fill="#6B7280"
                    >
                      {bar.label}
                    </text>
                  </g>
                );
              })}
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
                        const slotW = 400 / chartBars.length;
                        const cx = 10 + slotW * idx + slotW / 2;
                        const h = Math.max(12, Math.round((bar.amount / maxBarAmount) * 78));
                        return `${cx},${106 - h}`;
                      })
                      .join(' ')}
                  />
                  {chartBars.map((bar, idx) => {
                    const slotW = 400 / chartBars.length;
                    const cx = 10 + slotW * idx + slotW / 2;
                    const h = Math.max(12, Math.round((bar.amount / maxBarAmount) * 78));
                    return (
                      <circle
                        key={`pt-${idx}`}
                        cx={cx}
                        cy={106 - h}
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

        {/* Invoice Status Breakdown (5 cols) */}
        <section className="xl:col-span-5 bg-white border border-[#E6E8F0] rounded-[22px] p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-[12px] font-bold uppercase tracking-[0.06em] text-[#14141A]">
                Статус счетов ({totalInvoicesCount})
              </h2>
              <p className="text-[11px] text-[#717684] mt-0.5">Ежемесячная постоплата клиентов</p>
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

          <div className="h-8 w-full rounded-[10px] overflow-hidden flex gap-1 bg-[#F4F5FA]">
            {totalInvoicesCount === 0 ? (
              <div className="w-full flex items-center justify-center text-[10.5px] text-[#717684]">
                Счетов пока нет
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

          <div className="grid grid-cols-3 gap-3 pt-1">
            <div className="p-3 rounded-[14px] bg-[#F7F8FC] border border-[#ECEEF5]">
              <div className="flex items-center gap-1.5 text-[10.5px] text-[#6B7280]">
                <span className="w-2 h-2 rounded-full bg-[#14141A]" />
                <span>Оплачены</span>
              </div>
              <div className="text-[20px] font-bold text-[#14141A] tabular-nums mt-1">
                {paidInvoices.length}
              </div>
            </div>
            <div className="p-3 rounded-[14px] bg-[#F7F8FC] border border-[#ECEEF5]">
              <div className="flex items-center gap-1.5 text-[10.5px] text-[#6B7280]">
                <span className="w-2 h-2 rounded-full bg-[#2F44FF]" />
                <span>Выставлены</span>
              </div>
              <div className="text-[20px] font-bold text-[#14141A] tabular-nums mt-1">
                {issuedInvoices.length}
              </div>
            </div>
            <div className="p-3 rounded-[14px] bg-[#F7F8FC] border border-[#ECEEF5]">
              <div className="flex items-center gap-1.5 text-[10.5px] text-[#6B7280]">
                <span className="w-2 h-2 rounded-full bg-[#D9DDF2]" />
                <span>Открыты</span>
              </div>
              <div className="text-[20px] font-bold text-[#14141A] tabular-nums mt-1">
                {openInvoices.length}
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
