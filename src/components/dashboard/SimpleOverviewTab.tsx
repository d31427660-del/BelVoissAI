import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  PhoneCallingRoundedIcon as PhoneCall,
  WalletMoneyIcon as Wallet,
  ClockCircleIcon as Clock,
  PlayIcon as Play,
  PauseIcon as Pause,
  CheckCircleIcon as CheckCircle2,
  ArrowRightIcon as ArrowRight,
  ShieldCheckIcon as ShieldCheck,
  SoundwaveCircleIcon as Radio,
  AltArrowRightIcon as ChevronRight,
  AltArrowDownIcon as ChevronDown,
  CpuBoltIcon as Bot,
  ShareCircleIcon as Network
} from '@solar-icons/react/bold-duotone';
import { AgentConfig, CallLog, SipSettings, UserSession, VoiceId } from '../../types';
import { VoiceSimulator } from '../../lib/speechSynth';
import { isMockCompanyOrTest } from '../../lib/botDialogueEngine';
import { StatCard } from '@/components/motion';

interface SimpleOverviewTabProps {
  user: UserSession;
  agent: AgentConfig;
  callLogs: CallLog[];
  sipSettings: SipSettings;
  onNavigateTab: (tab: 'overview' | 'agent' | 'leads' | 'phone' | 'calls' | 'integrations' | 'billing') => void;
  onOpenVoiceTest: () => void;
  onToggleActive: () => void;
  onOpenTopUp?: () => void;
}

function buildRealSeriesPoints(logs: CallLog[], maxBuckets: number): number[] {
  if (logs.length === 0) return [0, 0];
  // callLogs are newest-first; reverse to chronological order
  const chronological = [...logs].reverse();
  const byDay = new Map<string, number>();
  for (const log of chronological) {
    const dayKey = (log.timestamp || '').split(/[ ,]/)[0] || log.id;
    const value = (log.dealValueByn && log.dealValueByn > 0) ? log.dealValueByn : 1;
    byDay.set(dayKey, (byDay.get(dayKey) || 0) + value);
  }
  const dayValues = Array.from(byDay.values());
  // If all calls happened on a single day, plot cumulative progression per call
  if (dayValues.length < 2) {
    let running = 0;
    const perCall = chronological.slice(-maxBuckets).map((c) => {
      running += (c.dealValueByn && c.dealValueByn > 0) ? c.dealValueByn : 1;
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
  onNavigateTab,
  onOpenVoiceTest,
  onToggleActive
}) => {
  const [playingCallId, setPlayingCallId] = useState<string | null>(null);
  const playbackRunRef = useRef(0);

  useEffect(() => {
    return () => {
      playbackRunRef.current += 1;
      VoiceSimulator.stop();
    };
  }, []);

  const totalCalls = callLogs.length;
  const leadsCount = callLogs.filter((c) => c.status === 'lead_captured').length;
  const savedRevenueByn = callLogs.reduce((sum, c) => sum + (c.dealValueByn || 0), 0);
  const recentCalls = callLogs.slice(0, 4);
  const freeMins = user.billing?.freeMinutesRemaining ?? user.balanceMinutes ?? 0;
  const unpaidDebtByn = user.billing?.unpaidDebtByn ?? 0;
  const creditLimitByn = user.billing?.creditLimitByn ?? 100;
  const isSuspended = user.billing?.billingStatus === 'suspended' || unpaidDebtByn > creditLimitByn;
  const isBotOnline = agent.isActive && !isSuspended;
  const isOwnSip = user.billing ? user.billing.numberRentalMode === 'own_sip' : Boolean(sipSettings.byoSipMode);

  // Реальный статус выполнения 3 шагов настройки
  const effectiveCompany = (agent.companyName || user.companyName || '').trim();
  const isStep1Done = Boolean(
    effectiveCompany &&
      !isMockCompanyOrTest(effectiveCompany) &&
      agent.pricingAndServices?.trim().length > 0
  );
  const isStep2Done = totalCalls > 0;
  const isStep3Done = Boolean(
    isOwnSip
      ? sipSettings.sipLogin?.trim()
      : sipSettings.assignedDid?.trim() || sipSettings.callerId?.trim()
  );
  const completedStepsCount = [isStep1Done, isStep2Done, isStep3Done].filter(Boolean).length;
  const isAllStepsDone = completedStepsCount === 3;

  const statSeries = useMemo(() => {
    const recentLogs = callLogs.slice(0, 14);
    const recentRevenue = recentLogs.reduce((s, c) => s + (c.dealValueByn || 0), 0);
    const hasRevenue = savedRevenueByn > 0;

    return {
      week: {
        valueLabel: hasRevenue ? `${recentRevenue.toLocaleString('ru-RU')} BYN` : `${recentLogs.length} зв.`,
        deltaLabel: `${recentLogs.length} обр.`,
        subtitle: 'Динамика последних обращений · ответ ~0.5 сек',
        points: buildRealSeriesPoints(recentLogs, 7),
      },
      month: {
        valueLabel: hasRevenue ? `${savedRevenueByn.toLocaleString('ru-RU')} BYN` : `${totalCalls} зв.`,
        deltaLabel: `${leadsCount} записей`,
        subtitle: 'Фактические данные по журналу звонков за месяц',
        points: buildRealSeriesPoints(callLogs.slice(0, 30), 10),
      },
      year: {
        valueLabel: hasRevenue ? `${savedRevenueByn.toLocaleString('ru-RU')} BYN` : `${totalCalls} зв.`,
        deltaLabel: `Всего: ${totalCalls}`,
        subtitle: 'Накопленный итог за всё время работы аккаунта',
        points: buildRealSeriesPoints(callLogs, 12),
      },
    };
  }, [callLogs, leadsCount, savedRevenueByn, totalCalls]);

  const handlePlayAudio = async (call: CallLog) => {
    if (playingCallId === call.id) {
      playbackRunRef.current += 1;
      VoiceSimulator.stop();
      setPlayingCallId(null);
      return;
    }

    const runId = ++playbackRunRef.current;
    VoiceSimulator.stop();
    setPlayingCallId(call.id);

    const botVoice: VoiceId = agent.voice === 'maxim' ? 'maxim' : 'anna';
    const callerVoice: VoiceId = botVoice === 'maxim' ? 'anna' : 'maxim';
    const turns =
      call.transcript.length > 0
        ? call.transcript
        : [{ speaker: 'assistant' as const, text: call.summary, time: '0:01' }];

    for (const turn of turns) {
      if (playbackRunRef.current !== runId) return;
      const voiceForTurn = turn.speaker === 'assistant' ? botVoice : callerVoice;
      await VoiceSimulator.speak(turn.text, voiceForTurn);
    }

    if (playbackRunRef.current === runId) {
      setPlayingCallId(null);
    }
  };

  const renderChecklistGrid = () => (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
      {/* Step 1 */}
      <button
        type="button"
        onClick={() => onNavigateTab('agent')}
        className={`p-4 sm:p-5 rounded-[18px] border text-left transition-colors group flex flex-col justify-between gap-3.5 cursor-pointer ${
          isStep1Done
            ? 'bg-white hover:bg-[#F5F5F5] border-black/[0.08]'
            : 'bg-[#F5F5F5] hover:bg-[#EBEBEB] border-black/15'
        }`}
      >
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-bold text-[#737373]">Шаг 01</span>
            <span
              className={`w-7 h-7 rounded-[9px] flex items-center justify-center ${
                isStep1Done ? 'bg-[#6BFF91] text-black' : 'bg-white text-black border border-black/[0.08]'
              }`}
            >
              {isStep1Done ? <CheckCircle2 className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
            </span>
          </div>
          <div>
            <div className="font-display text-[14.5px] font-bold text-black">
              Услуги, цены и голос
            </div>
            <p className="text-[12px] text-[#525252] leading-relaxed mt-1">
              Укажите сферу бизнеса, адрес, график и прайс-лист в BYN.
            </p>
          </div>
        </div>

        <div className="pt-2.5 border-t border-black/[0.06] flex items-center justify-between text-[11.5px]">
          <span
            className={`font-mono text-[10px] px-2 py-0.5 rounded-full font-semibold ${
              isStep1Done ? 'bg-[#6BFF91]/35 text-black' : 'bg-[#D8E738] text-black'
            }`}
          >
            {isStep1Done ? 'Готово' : 'Заполнить'}
          </span>
          <span className="inline-flex items-center gap-1 text-black font-semibold group-hover:translate-x-0.5 transition-transform">
            <span>{isStep1Done ? 'Изменить' : 'Открыть'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </div>
      </button>

      {/* Step 2 */}
      <button
        type="button"
        onClick={onOpenVoiceTest}
        className={`p-4 sm:p-5 rounded-[18px] border text-left transition-colors group flex flex-col justify-between gap-3.5 cursor-pointer ${
          isStep2Done
            ? 'bg-white hover:bg-[#F5F5F5] border-black/[0.08]'
            : 'bg-[#F5F5F5] hover:bg-[#EBEBEB] border-black/15'
        }`}
      >
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-bold text-[#737373]">Шаг 02</span>
            <span
              className={`w-7 h-7 rounded-[9px] flex items-center justify-center ${
                isStep2Done ? 'bg-[#6BFF91] text-black' : 'bg-white text-black border border-black/[0.08]'
              }`}
            >
              {isStep2Done ? <CheckCircle2 className="w-4 h-4" /> : <Radio className="w-4 h-4" />}
            </span>
          </div>
          <div>
            <div className="font-display text-[14.5px] font-bold text-black">
              Пробный диалог
            </div>
            <p className="text-[12px] text-[#525252] leading-relaxed mt-1">
              Позвоните боту прямо в браузере и проверьте ответы по прайсу.
            </p>
          </div>
        </div>

        <div className="pt-2.5 border-t border-black/[0.06] flex items-center justify-between text-[11.5px]">
          <span
            className={`font-mono text-[10px] px-2 py-0.5 rounded-full font-semibold ${
              isStep2Done ? 'bg-[#6BFF91]/35 text-black' : 'bg-[#D8E738] text-black'
            }`}
          >
            {isStep2Done ? `Проверено (${totalCalls})` : 'Проверить'}
          </span>
          <span className="inline-flex items-center gap-1 text-black font-semibold group-hover:translate-x-0.5 transition-transform">
            <span>Позвонить</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </div>
      </button>

      {/* Step 3 */}
      <button
        type="button"
        onClick={() => onNavigateTab('phone')}
        className={`p-4 sm:p-5 rounded-[18px] border text-left transition-colors group flex flex-col justify-between gap-3.5 cursor-pointer ${
          isStep3Done
            ? 'bg-white hover:bg-[#F5F5F5] border-black/[0.08]'
            : 'bg-[#F5F5F5] hover:bg-[#EBEBEB] border-black/15'
        }`}
      >
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-bold text-[#737373]">Шаг 03</span>
            <span
              className={`w-7 h-7 rounded-[9px] flex items-center justify-center ${
                isStep3Done ? 'bg-[#6BFF91] text-black' : 'bg-white text-black border border-black/[0.08]'
              }`}
            >
              {isStep3Done ? <CheckCircle2 className="w-4 h-4" /> : <Network className="w-4 h-4" />}
            </span>
          </div>
          <div>
            <div className="font-display text-[14.5px] font-bold text-black">
              Подключение номера
            </div>
            <p className="text-[12px] text-[#525252] leading-relaxed mt-1">
              Включите переадресацию за 10 секунд или свой SIP-номер.
            </p>
          </div>
        </div>

        <div className="pt-2.5 border-t border-black/[0.06] flex items-center justify-between text-[11.5px]">
          <span
            className={`font-mono text-[10px] px-2 py-0.5 rounded-full font-semibold ${
              isStep3Done ? 'bg-[#6BFF91]/35 text-black' : 'bg-[#D8E738] text-black'
            }`}
          >
            {isStep3Done ? 'Подключено' : 'Подключить'}
          </span>
          <span className="inline-flex items-center gap-1 text-black font-semibold group-hover:translate-x-0.5 transition-transform">
            <span>{isStep3Done ? 'Открыть' : 'Настроить'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </div>
      </button>
    </div>
  );

  return (
    <div className="space-y-5">
      {isSuspended && (
        <div
          role="alert"
          className="p-5 rounded-[20px] bg-[#FFF5F3] border border-[#FE432A]/40 text-[#7F1D1D] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="space-y-1">
            <div className="font-display text-[15px] font-bold text-black">
              Кредитный лимит ({creditLimitByn} BYN) превышен — бот временно на паузе
            </div>
            <p className="text-[13px] text-[#7F1D1D] leading-relaxed">
              Задолженность составляет <strong className="font-mono">{unpaidDebtByn.toFixed(2)} BYN</strong>. Погасите счёт картой или через ЕРИП, чтобы возобновить приём звонков.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('billing')}
            className="min-h-[40px] px-5 rounded-full bg-[#FE432A] hover:bg-[#DC2626] text-white text-[12px] font-semibold shrink-0 cursor-pointer transition-colors"
          >
            Оплатить долг ({unpaidDebtByn.toFixed(2)} BYN)
          </button>
        </div>
      )}

      {/* 1. Compact Master Control Card */}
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
                  ? 'Принимает звонки 24/7'
                  : isSuspended
                  ? `Приостановлен · лимит ${creditLimitByn} BYN`
                  : 'Поставлен на паузу'}
              </span>

              <span className="font-mono text-[11px] text-white/55">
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
                  {sipSettings.callerId || sipSettings.assignedDid || 'Телефонная линия не указана'}
                </span>
              </span>

              {!isStep3Done && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('phone')}
                  className="text-[#6BFF91] hover:underline underline-offset-4 text-[12px] font-medium cursor-pointer"
                >
                  Подключить номер →
                </button>
              )}
            </div>
          </div>

          {/* Master Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-center shrink-0">
            <button
              type="button"
              onClick={onOpenVoiceTest}
              className="min-h-[42px] px-5 rounded-full bg-[#6BFF91] hover:bg-[#52F07A] text-black text-[13px] font-semibold flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Radio className="w-4 h-4" />
              <span>Позвонить боту</span>
            </button>

            <button
              type="button"
              disabled={isSuspended}
              onClick={() => {
                if (!isSuspended) onToggleActive();
              }}
              className={`min-h-[42px] px-4 rounded-full text-[12.5px] font-semibold transition-colors border ${
                isSuspended
                  ? 'bg-[#FE432A]/15 text-[#FCA5A5] border-[#FE432A]/30 cursor-not-allowed'
                  : agent.isActive
                  ? 'bg-white/[0.08] hover:bg-white/[0.14] text-white border-white/15 cursor-pointer'
                  : 'bg-white text-black border-white hover:bg-[#D8E738] cursor-pointer'
              }`}
            >
              {isSuspended
                ? 'Приостановлен'
                : agent.isActive
                ? 'Поставить на паузу'
                : 'Включить бота'}
            </button>
          </div>
        </div>
      </div>

      {/* 2A. Onboarding Checklist FIRST when setup is incomplete */}
      {!isAllStepsDone && (
        <section className="p-5 sm:p-6 rounded-[22px] bg-white border border-black/[0.08] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-[17px] font-bold text-black tracking-[-0.02em]">
                Быстрый запуск в 3 шага
              </h2>
              <p className="text-[12.5px] text-[#737373]">
                Завершите настройку, чтобы бот начал принимать реальные звонки клиентов
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              <div className="flex items-center gap-1" aria-hidden="true">
                {[isStep1Done, isStep2Done, isStep3Done].map((done, i) => (
                  <span
                    key={i}
                    className={`w-6 h-1.5 rounded-full ${done ? 'bg-black' : 'bg-black/[0.1]'}`}
                  />
                ))}
              </div>
              <span className="font-mono text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#F5F5F5] text-black border border-black/[0.08]">
                {completedStepsCount} из 3
              </span>
            </div>
          </div>

          {renderChecklistGrid()}
        </section>
      )}

      {/* 3. Calm, High-Contrast KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="p-5 rounded-[20px] bg-[#F5F5F5] border border-black/[0.06] flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-semibold text-[#525252]">Принято звонков</span>
            <PhoneCall className="w-4 h-4 text-black/40" />
          </div>
          <div>
            <div className="font-display text-3xl font-bold text-black tracking-[-0.035em] tabular-nums">
              {totalCalls}
            </div>
            <p className="text-[12px] text-[#737373] mt-1">
              {leadsCount > 0 ? `Записано клиентов: ${leadsCount}` : 'Без пропущенных вызовов'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigateTab('leads')}
          className="p-5 rounded-[20px] bg-white hover:bg-[#F5F5F5] border border-black/[0.08] text-left flex flex-col justify-between gap-3 transition-colors group cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-semibold text-[#525252]">Сумма заявок</span>
            <Wallet className="w-4 h-4 text-[#15803D]" />
          </div>
          <div>
            <div className="font-display text-3xl font-bold text-black tracking-[-0.035em] tabular-nums">
              {savedRevenueByn > 0 ? `+${savedRevenueByn.toLocaleString('ru-RU')}` : '0'}{' '}
              <span className="text-base font-mono font-semibold text-[#737373]">BYN</span>
            </div>
            <div className="text-[12px] text-[#737373] mt-1 flex items-center justify-between gap-2">
              <span>По прайс-листу компании</span>
              <span className="font-semibold text-black group-hover:translate-x-0.5 transition-transform">
                Заявки →
              </span>
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('billing')}
          className="p-5 rounded-[20px] bg-white hover:bg-[#F5F5F5] border border-black/[0.08] text-left flex flex-col justify-between gap-3 transition-colors group cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-semibold text-[#525252]">Счёт за месяц</span>
            <Clock className="w-4 h-4 text-black/45" />
          </div>
          <div>
            <div className="font-display text-3xl font-bold text-black tracking-[-0.035em] tabular-nums">
              {unpaidDebtByn.toFixed(2)}{' '}
              <span className="text-base font-mono font-semibold text-[#737373]">BYN</span>
            </div>
            <div className="text-[12px] text-[#737373] mt-1 flex items-center justify-between gap-2">
              <span className="truncate">
                {freeMins > 0
                  ? `Бонус: ${freeMins.toFixed(1)} мин`
                  : `${(user.ratePerMinute || 0.45).toFixed(2)} BYN/мин`}
              </span>
              <span className="font-semibold text-black group-hover:translate-x-0.5 transition-transform shrink-0">
                Тариф →
              </span>
            </div>
          </div>
        </button>
      </div>

      {/* 4. Real Analytics Chart (only rendered when there are calls so 0-call screens stay clean) */}
      {totalCalls > 0 && (
        <StatCard
          title="Динамика заявок и обработанных звонков"
          series={statSeries}
        />
      )}

      {/* 5. Recent Call Leads Section */}
      <section className="p-5 sm:p-6 rounded-[22px] bg-[#F5F5F5] border border-black/[0.06] space-y-3.5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-[17px] font-bold text-black tracking-[-0.02em]">
            Последние звонки
          </h2>

          {callLogs.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigateTab('leads')}
              className="min-h-[36px] px-3.5 rounded-full bg-white hover:bg-black hover:text-white border border-black/[0.08] text-black text-[12px] font-semibold flex items-center gap-1 transition-colors cursor-pointer shrink-0"
            >
              <span>Все заявки ({callLogs.length})</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="space-y-2">
          {recentCalls.length === 0 ? (
            <div className="py-8 px-4 rounded-[16px] bg-white border border-black/[0.06] text-center space-y-3">
              <p className="text-[13px] text-[#525252] max-w-md mx-auto">
                В журнале пока нет звонков. Проверьте бота голосом — тестовый диалог сразу появится здесь.
              </p>
              <button
                type="button"
                onClick={onOpenVoiceTest}
                className="min-h-[40px] px-5 rounded-full bg-black hover:bg-[#171717] text-white text-[12px] font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Radio className="w-4 h-4 text-[#6BFF91]" />
                <span>Сделать пробный звонок</span>
              </button>
            </div>
          ) : (
            recentCalls.map((call) => (
              <div
                key={call.id}
                className="p-3.5 sm:p-4 rounded-[16px] bg-white border border-black/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start sm:items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => handlePlayAudio(call)}
                    aria-label={playingCallId === call.id ? 'Остановить запись' : 'Послушать запись ответа'}
                    className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                      playingCallId === call.id
                        ? 'bg-black text-[#6BFF91]'
                        : 'bg-[#F5F5F5] text-black hover:bg-black hover:text-white'
                    }`}
                    title="Послушать запись ответа"
                  >
                    {playingCallId === call.id ? (
                      <Pause className="w-4 h-4" />
                    ) : (
                      <Play className="w-4 h-4 ml-0.5" />
                    )}
                  </button>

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
                    <span className="font-mono text-[11px] font-bold text-black bg-[#F5F5F5] border border-black/[0.06] px-2.5 py-1 rounded-full tabular-nums">
                      +{call.dealValueByn} BYN
                    </span>
                  )}
                  <span className="font-mono text-[11px] text-[#737373] tabular-nums">
                    {call.timestamp.split(' ')[1] || call.timestamp}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* 2B. Collapsed Checklist when all 3 steps are already completed */}
      {isAllStepsDone && (
        <details className="group rounded-[18px] bg-white border border-black/[0.08] overflow-hidden">
          <summary className="px-5 py-3.5 flex items-center justify-between gap-3 text-[13px] font-semibold text-black hover:bg-[#F5F5F5] cursor-pointer list-none transition-colors">
            <div className="flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-full bg-[#6BFF91] text-black flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5" />
              </span>
              <span>Бот полностью настроен (все 3 шага выполнены)</span>
            </div>
            <ChevronDown className="w-4 h-4 text-[#737373] transition-transform group-open:rotate-180 shrink-0" />
          </summary>
          <div className="p-5 pt-3 border-t border-black/[0.06] bg-[#F5F5F5]/50">
            {renderChecklistGrid()}
          </div>
        </details>
      )}

      {/* 6. Minimal Data Safety Note */}
      <div className="px-4 py-3 rounded-[14px] bg-[#F5F5F5]/60 text-[11.5px] text-[#737373] flex items-center gap-2.5">
        <ShieldCheck className="w-4 h-4 text-[#525252] shrink-0" />
        <span>
          Обработка записей разговоров и персональных данных в соответствии с Законом РБ № 99‑З · ИП Беляков К.О. (УНП 193991846).
        </span>
      </div>
    </div>
  );
};
