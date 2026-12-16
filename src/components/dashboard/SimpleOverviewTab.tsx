import React, { useState, useMemo, useEffect } from 'react';
import {
  PhoneCallingRoundedIcon as PhoneCall,
  WalletMoneyIcon as Wallet,
  ClockCircleIcon as Clock,
  ChatRoundDotsIcon as MessageSquare,
  ShieldCheckIcon as ShieldCheck,
  AltArrowRightIcon as ChevronRight,
} from '@solar-icons/react/bold-duotone';
import { AgentConfig, AgentQuickNotes, CallLog, SipSettings, TelegramSettings, UserSession } from '../../types';
import { VOXI_CONTACTS, TelegramIcon } from '../../lib/contacts';
import { StatCard } from '@/components/motion';

interface SimpleOverviewTabProps {
  user: UserSession;
  agent: AgentConfig;
  callLogs: CallLog[];
  sipSettings: SipSettings;
  telegramSettings: TelegramSettings;
  onNavigateTab: (tab: 'overview' | 'leads' | 'billing') => void;
  onToggleActive: () => void;
  onSaveQuickNotes?: (notes: AgentQuickNotes) => Promise<void>;
}

function buildRealSeriesPoints(logs: CallLog[], maxBuckets: number): number[] {
  if (logs.length === 0) return [0, 0];
  const chronological = [...logs].reverse();
  const byDay = new Map<string, number>();
  for (const log of chronological) {
    const dayKey = (log.timestamp || '').split(/[ ,]/)[0] || log.id;
    const value = log.dealValueByn && log.dealValueByn > 0 ? log.dealValueByn : 1;
    byDay.set(dayKey, (byDay.get(dayKey) || 0) + value);
  }
  const dayValues = Array.from(byDay.values());
  if (dayValues.length < 2) {
    let running = 0;
    const perCall = chronological.slice(-maxBuckets).map((c) => {
      running += c.dealValueByn && c.dealValueByn > 0 ? c.dealValueByn : 1;
      return running;
    });
    return perCall.length >= 2 ? perCall : [0, perCall[0] || 1];
  }
  const sliced = dayValues.slice(-maxBuckets);
  return sliced.length >= 2 ? sliced : [0, sliced[0] || 1];
}

export const SimpleOverviewTab: React.FC<SimpleOverviewTabProps> = ({
  user,
  agent,
  callLogs,
  sipSettings,
  telegramSettings,
  onNavigateTab,
  onToggleActive,
  onSaveQuickNotes,
}) => {
  const [expandedCallId, setExpandedCallId] = useState<string | null>(null);
  const [dailyPromo, setDailyPromo] = useState<string>(agent.quickNotes?.dailyPromo || '');
  const [temporaryHours, setTemporaryHours] = useState<string>(agent.quickNotes?.temporaryHours || '');
  const [dutyTransferPhone, setDutyTransferPhone] = useState<string>(agent.quickNotes?.dutyTransferPhone || '');
  const [isSavingNotes, setIsSavingNotes] = useState(false);
  const [notesError, setNotesError] = useState<string | null>(null);

  useEffect(() => {
    setDailyPromo(agent.quickNotes?.dailyPromo || '');
    setTemporaryHours(agent.quickNotes?.temporaryHours || '');
    setDutyTransferPhone(agent.quickNotes?.dutyTransferPhone || '');
  }, [agent.quickNotes?.dailyPromo, agent.quickNotes?.temporaryHours, agent.quickNotes?.dutyTransferPhone]);

  const handleQuickNotesSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveQuickNotes || isSavingNotes) return;
    setNotesError(null);
    setIsSavingNotes(true);
    try {
      await onSaveQuickNotes({
        dailyPromo: dailyPromo.trim(),
        temporaryHours: temporaryHours.trim(),
        dutyTransferPhone: dutyTransferPhone.trim(),
      });
    } catch (err: unknown) {
      setNotesError(err instanceof Error ? err.message : 'Не удалось сохранить заметки для бота');
    } finally {
      setIsSavingNotes(false);
    }
  };

  const realCalls = useMemo(
    () =>
      callLogs.filter(
        (c) => !c.isTest && !c.id.startsWith('call-live-') && !c.id.startsWith('test-')
      ),
    [callLogs]
  );
  const totalCalls = user.callStats ? user.callStats.totalCalls : realCalls.length;
  const leadsCount = user.callStats
    ? user.callStats.leadsCount
    : realCalls.filter((c) => c.status === 'lead_captured').length;
  const savedRevenueByn = user.callStats
    ? user.callStats.savedRevenueByn
    : realCalls.reduce((sum, c) => sum + (c.dealValueByn || 0), 0);
  const recentCalls = realCalls.slice(0, 5);
  const unpaidDebtByn = user.billing?.unpaidDebtByn ?? 0;
  const creditLimitByn = user.billing?.creditLimitByn && user.billing.creditLimitByn > 0 ? user.billing.creditLimitByn : 100;
  const effectiveRateByn = user.ratePerMinute && user.ratePerMinute > 0 ? user.ratePerMinute : 0.65;
  const isSuspended = user.billing?.billingStatus === 'suspended' || unpaidDebtByn >= creditLimitByn;
  const isBotOnline = agent.isActive && !isSuspended;

  const statSeries = useMemo(() => {
    const recentLogs = realCalls.slice(0, 14);
    const recentRevenue = recentLogs.reduce((s, c) => s + (c.dealValueByn || 0), 0);
    const hasRevenue = savedRevenueByn > 0;

    return {
      week: {
        valueLabel: hasRevenue ? `${recentRevenue.toLocaleString('ru-RU')} BYN` : `${recentLogs.length} зв.`,
        deltaLabel: `${recentLogs.length} обр.`,
        subtitle: 'Перехваченные вызовы · отклик ~1 сек',
        points: buildRealSeriesPoints(recentLogs, 7),
      },
      month: {
        valueLabel: hasRevenue ? `${savedRevenueByn.toLocaleString('ru-RU')} BYN` : `${totalCalls} зв.`,
        deltaLabel: `${leadsCount} записей`,
        subtitle: 'Спасённые обращения за текущий месяц',
        points: buildRealSeriesPoints(realCalls.slice(0, 30), 10),
      },
      year: {
        valueLabel: hasRevenue ? `${savedRevenueByn.toLocaleString('ru-RU')} BYN` : `${totalCalls} зв.`,
        deltaLabel: `Всего: ${totalCalls}`,
        subtitle: 'Накопленный результат за всё время работы',
        points: buildRealSeriesPoints(realCalls, 12),
      },
    };
  }, [realCalls, leadsCount, savedRevenueByn, totalCalls]);

  return (
    <div className="space-y-5">
      {isSuspended && (
        <div
          role="alert"
          className="p-5 rounded-[20px] bg-[#FFF5F3] border border-[#FE432A]/40 text-[#7F1D1D] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="space-y-1">
            <div className="font-display text-[15px] font-bold text-black">
              Достигнут лимит постоплаты ({creditLimitByn} BYN) — перехват звонков на паузе
            </div>
            <p className="text-[13px] text-[#7F1D1D] leading-relaxed">
              Текущий счёт составляет <strong className="font-mono">{unpaidDebtByn.toFixed(2)} BYN</strong>. Оплатите счёт в 1 клик картой или через ЕРИП — линия включится автоматически.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('billing')}
            className="min-h-[42px] px-5 rounded-full bg-[#FE432A] hover:bg-[#DC2626] text-white text-[12.5px] font-semibold shrink-0 cursor-pointer transition-colors"
          >
            Оплатить счёт ({unpaidDebtByn.toFixed(2)} BYN)
          </button>
        </div>
      )}

      {/* 1. Master Status Card */}
      <div className="voxi-dot-surface p-5 sm:p-7 rounded-[24px] text-white border border-black">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className={`inline-flex items-center gap-2 px-3 py-1 rounded-full font-mono text-[10.5px] uppercase tracking-[0.08em] font-semibold border ${
                  isBotOnline
                    ? 'bg-[#6BFF91]/15 text-[#6BFF91] border-[#6BFF91]/30'
                    : isSuspended
                    ? 'bg-[#FE432A]/20 text-[#FCA5A5] border-[#FE432A]/40'
                    : 'bg-white/10 text-white/70 border-white/15'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isBotOnline ? 'bg-[#6BFF91] animate-pulse' : isSuspended ? 'bg-[#FE432A]' : 'bg-white/50'
                  }`}
                />
                {isBotOnline
                  ? 'Перехват активен 24/7'
                  : isSuspended
                  ? `Пауза · порог ${creditLimitByn} BYN`
                  : 'Поставлен на паузу'}
              </span>

              <span className="font-mono text-[11px] text-white/60">
                Голос: {agent.voice === 'maxim' ? 'Максим' : 'Анна'}
              </span>
            </div>

            <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-[-0.03em] leading-[1.15] text-white break-words">
              {agent.companyName || user.companyName || 'Моя компания'}
            </h1>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12.5px] text-white/70">
              <span className="inline-flex items-center gap-1.5">
                <PhoneCall className="w-3.5 h-3.5 text-white/45 shrink-0" />
                <span className="font-mono text-white">
                  {sipSettings.assignedDid || sipSettings.callerId || user.ownerPhone || 'Линия подключена под ключ'}
                </span>
              </span>
              {user.unp && (
                <span className="font-mono text-[11.5px] text-white/55">
                  УНП {user.unp}
                </span>
              )}
            </div>
          </div>

          {/* Primary Line Control */}
          <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-center shrink-0">
            <button
              type="button"
              disabled={isSuspended}
              onClick={() => {
                if (!isSuspended) onToggleActive();
              }}
              className={`min-h-[42px] px-5 rounded-full text-[13px] font-semibold transition-colors border ${
                isSuspended
                  ? 'bg-[#FE432A]/15 text-[#FCA5A5] border-[#FE432A]/30 cursor-not-allowed'
                  : agent.isActive
                  ? 'bg-white/[0.1] hover:bg-white/[0.16] text-white border-white/15 cursor-pointer'
                  : 'bg-[#6BFF91] text-black border-[#6BFF91] hover:bg-[#52F07A] cursor-pointer'
              }`}
            >
              {isSuspended
                ? 'Приостановлен'
                : agent.isActive
                ? 'Поставить на паузу'
                : 'Включить линию'}
            </button>
          </div>
        </div>
      </div>

      {/* 2. KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="p-5 rounded-[20px] bg-white border border-black/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.03)] flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-semibold text-[#525252]">Спасено звонков</span>
            <PhoneCall className="w-4 h-4 text-black/40" />
          </div>
          <div>
            <div className="font-display text-3xl font-bold text-black tracking-[-0.035em] tabular-nums">
              {totalCalls}
            </div>
            <p className="text-[12px] text-[#737373] mt-1">
              {leadsCount > 0 ? `Записано клиентов: ${leadsCount}` : 'Пропущенные и вечерние вызовы'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigateTab('leads')}
          className="p-5 rounded-[20px] bg-white hover:border-black/20 border border-black/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.03)] text-left flex flex-col justify-between gap-3 transition-colors group cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-semibold text-[#525252]">Сумма спасённых заявок</span>
            <Wallet className="w-4 h-4 text-[#15803D]" />
          </div>
          <div>
            <div className="font-display text-3xl font-bold text-black tracking-[-0.035em] tabular-nums">
              {savedRevenueByn > 0 ? `+${savedRevenueByn.toLocaleString('ru-RU')}` : '0'}{' '}
              <span className="text-base font-mono font-semibold text-[#737373]">BYN</span>
            </div>
            <div className="text-[12px] text-[#737373] mt-1 flex items-center justify-between gap-2">
              <span>По вашему прайс-листу</span>
              <span className="font-semibold text-black group-hover:translate-x-0.5 transition-transform">
                Заявки →
              </span>
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('billing')}
          className="p-5 rounded-[20px] bg-white hover:border-black/20 border border-black/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.03)] text-left flex flex-col justify-between gap-3 transition-colors group cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-semibold text-[#525252]">К оплате за месяц</span>
            <Clock className="w-4 h-4 text-black/45" />
          </div>
          <div>
            <div className="font-display text-3xl font-bold text-black tracking-[-0.035em] tabular-nums">
              {unpaidDebtByn.toFixed(2)}{' '}
              <span className="font-mono text-base font-semibold text-[#737373]">/ {creditLimitByn} BYN</span>
            </div>
            <div className="text-[12px] text-[#737373] mt-1 flex items-center justify-between gap-2">
              <span className="truncate">0 BYN/мес · {effectiveRateByn.toFixed(2)} BYN/мин</span>
              <span className="font-semibold text-black group-hover:translate-x-0.5 transition-transform shrink-0">
                Оплата →
              </span>
            </div>
          </div>
        </button>
      </div>

      {/* 3. Real Analytics Chart */}
      {totalCalls > 0 && (
        <StatCard
          title="Динамика спасённых звонков и записей"
          series={statSeries}
        />
      )}

      {/* 4. Recent Call Leads Section */}
      <section className="p-5 sm:p-6 rounded-[22px] bg-white border border-black/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3.5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-[17px] font-bold text-black tracking-[-0.02em]">
            Последние перехваченные звонки
          </h2>

          {realCalls.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigateTab('leads')}
              className="min-h-[36px] px-3.5 rounded-full bg-[#F5F5F5] hover:bg-black hover:text-white border border-black/[0.06] text-black text-[12px] font-semibold flex items-center gap-1 transition-colors cursor-pointer shrink-0"
            >
              <span>Все звонки ({realCalls.length})</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="space-y-2">
          {recentCalls.length === 0 ? (
            <div className="py-7 px-4 rounded-[16px] bg-[#F7F7F8] border border-black/[0.05] text-center">
              <p className="text-[13px] text-[#525252] max-w-md mx-auto leading-relaxed">
                Пока перехваченных звонков не было. Как только администратор не успеет снять трубку или поступит вечерний звонок — заявка сразу появится здесь и в вашем Telegram.
              </p>
            </div>
          ) : (
            recentCalls.map((call) => {
              const isExpanded = expandedCallId === call.id;
              return (
                <div
                  key={call.id}
                  className="p-3.5 sm:p-4 rounded-[16px] bg-[#F7F7F8] border border-black/[0.06] space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start sm:items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-full bg-white border border-black/[0.08] text-black flex items-center justify-center shrink-0">
                        <PhoneCall className="w-4 h-4" />
                      </div>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[13.5px] font-bold text-black">
                            {call.callerName || 'Новый клиент'}
                          </span>
                          <span className="text-[12px] text-[#737373] font-mono">
                            {call.callerNumber}
                          </span>
                        </div>
                        <p className="text-[12.5px] text-[#525252] line-clamp-1 mt-0.5">
                          {call.summary}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 sm:self-center pl-13 sm:pl-0 shrink-0">
                      {call.dealValueByn > 0 && (
                        <span className="font-mono text-[11px] font-bold text-black bg-white border border-black/[0.08] px-2.5 py-1 rounded-full tabular-nums">
                          +{call.dealValueByn} BYN
                        </span>
                      )}
                      <span className="font-mono text-[11px] text-[#737373] tabular-nums">
                        {/^\d{4}-\d{2}-\d{2}\s+(.+)$/.exec(call.timestamp)?.[1] || call.timestamp}
                      </span>
                      {call.transcript && call.transcript.length > 0 && (
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={() => setExpandedCallId(isExpanded ? null : call.id)}
                          className={`min-h-[32px] px-3 rounded-full text-[11.5px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer border ${
                            isExpanded
                              ? 'bg-black text-[#6BFF91] border-black'
                              : 'bg-white hover:bg-black hover:text-white text-black border-black/[0.08]'
                          }`}
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>{isExpanded ? 'Скрыть' : 'Диалог'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {isExpanded && call.transcript && call.transcript.length > 0 && (
                    <div className="p-3.5 rounded-[14px] bg-white border border-black/[0.06] space-y-2 text-[12px]">
                      <div className="font-mono text-[10px] uppercase tracking-[0.06em] text-[#737373]">
                        Текстовая стенограмма · аудио не хранится (Закон № 99‑З)
                      </div>
                      <div className="space-y-1.5">
                        {call.transcript.map((t, idx) => (
                          <div key={idx} className="leading-relaxed">
                            <span className="font-semibold text-black">
                              {t.speaker === 'assistant' ? 'ИИ-администратор' : 'Клиент'}:
                            </span>{' '}
                            <span className="text-[#404040]">{t.text}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* 4.5. Safe Owner Quick-Override Card (Акция дня / временный график / дежурный телефон) */}
      {onSaveQuickNotes && (
        <section className="p-5 sm:p-6 rounded-[22px] bg-white border border-black/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-[17px] font-bold text-black tracking-[-0.02em]">
                Акция дня и временный график
              </h2>
              <p className="text-[12px] text-[#737373] mt-0.5">
                Бот применит изменения на следующем звонке автоматически — без риска сломать основной сценарий
              </p>
            </div>
            {(agent.quickNotes?.dailyPromo || agent.quickNotes?.temporaryHours || agent.quickNotes?.dutyTransferPhone) && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#6BFF91]/20 border border-[#16A34A]/25 text-[#14532D] font-mono text-[10.5px] font-semibold self-start sm:self-auto shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-[#16A34A]" />
                Активно в сценарии
              </span>
            )}
          </div>

          {notesError && (
            <div role="alert" className="p-3 rounded-[14px] bg-[#FFF5F3] border border-[#FE432A]/35 text-[#7F1D1D] text-[12px]">
              {notesError}
            </div>
          )}

          <form onSubmit={handleQuickNotesSubmit} className="space-y-3">
            <div>
              <label htmlFor="voxi-quick-promo" className="block text-[12px] font-semibold text-[#262626] mb-1">
                Акция / объявление дня
              </label>
              <input
                id="voxi-quick-promo"
                type="text"
                maxLength={240}
                value={dailyPromo}
                onChange={(e) => setDailyPromo(e.target.value)}
                placeholder="Например: Сегодня скидка 10% на первичную диагностику при записи по телефону"
                className="w-full px-3.5 py-2.5 rounded-[14px] bg-[#F7F7F8] border border-black/[0.1] text-[13px] text-black placeholder-[#8E8E93] focus:outline-none focus:border-black"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="voxi-quick-hours" className="block text-[12px] font-semibold text-[#262626] mb-1">
                  Временный график работы
                </label>
                <input
                  id="voxi-quick-hours"
                  type="text"
                  maxLength={160}
                  value={temporaryHours}
                  onChange={(e) => setTemporaryHours(e.target.value)}
                  placeholder="Например: Завтра работаем 10:00–17:00, 1 мая — выходной"
                  className="w-full px-3.5 py-2.5 rounded-[14px] bg-[#F7F7F8] border border-black/[0.1] text-[13px] text-black placeholder-[#8E8E93] focus:outline-none focus:border-black"
                />
              </div>

              <div>
                <label htmlFor="voxi-quick-duty-phone" className="block text-[12px] font-semibold text-[#262626] mb-1">
                  Телефон дежурного для перевода (необязательно)
                </label>
                <input
                  id="voxi-quick-duty-phone"
                  type="tel"
                  maxLength={24}
                  value={dutyTransferPhone}
                  onChange={(e) => setDutyTransferPhone(e.target.value)}
                  placeholder="+375 (29) 000-00-00 или добавочный 105"
                  className="w-full px-3.5 py-2.5 rounded-[14px] bg-[#F7F7F8] border border-black/[0.1] text-[13px] font-mono text-black placeholder-[#8E8E93] focus:outline-none focus:border-black"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <span className="text-[11.5px] text-[#737373]">
                Оставьте поле пустым, чтобы вернуть базовое значение из профиля бота.
              </span>
              <button
                type="submit"
                disabled={isSavingNotes}
                className="min-h-[40px] px-5 rounded-full bg-black hover:bg-[#262626] text-white text-[12.5px] font-semibold transition-colors cursor-pointer disabled:opacity-50 shrink-0"
              >
                {isSavingNotes ? 'Сохранение…' : 'Сохранить для бота'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* 5. Read-Only Bot Profile Card + Turnkey Engineer CTA */}
      <section className="p-5 sm:p-6 rounded-[22px] bg-white border border-black/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-[17px] font-bold text-black tracking-[-0.02em]">
              Профиль моего бота
            </h2>
            <p className="text-[12px] text-[#737373] mt-0.5">
              Настройка и правки сценария включены под ключ (0 BYN) — обновляем за 10 минут
            </p>
          </div>
          <a
            href={VOXI_CONTACTS.telegramUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[38px] px-4 rounded-full bg-[#F5F5F5] hover:bg-black hover:text-white text-black text-[12.5px] font-semibold inline-flex items-center justify-center gap-2 transition-colors shrink-0 self-start sm:self-auto"
          >
            <TelegramIcon size={14} />
            <span>Изменить через инженера</span>
          </a>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[12.5px]">
          <div className="p-3.5 rounded-[14px] bg-[#F7F7F8] border border-black/[0.05]">
            <div className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#737373] mb-1">
              График работы
            </div>
            <div className="font-semibold text-black leading-snug">
              {agent.workingHours || 'Ежедневно 09:00–21:00'}
            </div>
          </div>

          <div className="p-3.5 rounded-[14px] bg-[#F7F7F8] border border-black/[0.05]">
            <div className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#737373] mb-1">
              Перевод на менеджера
            </div>
            <div className="font-mono font-semibold text-black leading-snug">
              {agent.phone || user.ownerPhone || 'Не указан'}
            </div>
          </div>

          <div className="p-3.5 rounded-[14px] bg-[#F7F7F8] border border-black/[0.05]">
            <div className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#737373] mb-1">
              Уведомления в Telegram
            </div>
            <div className="font-semibold text-black flex items-center gap-1.5 leading-snug">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  telegramSettings.isEnabled && telegramSettings.chatId?.trim()
                    ? 'bg-[#16A34A]'
                    : 'bg-[#A3A3A3]'
                }`}
              />
              <span>
                {telegramSettings.isEnabled && telegramSettings.chatId?.trim()
                  ? 'Подключён'
                  : 'Настраивается инженером'}
              </span>
            </div>
          </div>
        </div>

        {agent.firstMessage && (
          <div className="p-3.5 rounded-[14px] bg-[#F7F7F8] border border-black/[0.05] text-[12.5px]">
            <div className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#737373] mb-1">
              Приветствие клиенту
            </div>
            <p className="text-[#262626] leading-relaxed line-clamp-2">
              «{agent.firstMessage}»
            </p>
          </div>
        )}
      </section>

      {/* 6. Minimal Data Safety Note */}
      <div className="px-4 py-3 rounded-[14px] bg-white/70 border border-black/[0.05] text-[11.5px] text-[#737373] flex items-center gap-2.5">
        <ShieldCheck className="w-4 h-4 text-[#525252] shrink-0" />
        <span>
          Обработка текстовых стенограмм вызовов и персональных данных (без хранения аудиозаписей) в соответствии с Законом РБ № 99‑З · ИП Беляков К.О. (УНП 193991846).
        </span>
      </div>
    </div>
  );
};
