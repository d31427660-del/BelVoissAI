import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  PhoneCallingRoundedIcon as PhoneCall,
  WalletMoneyIcon as Wallet,
  ClockCircleIcon as Clock,
  PlayIcon as Play,
  PauseIcon as Pause,
  CheckCircleIcon as CheckCircle2,
  ShieldCheckIcon as ShieldCheck,
  SoundwaveCircleIcon as Radio,
  AltArrowRightIcon as ChevronRight,
} from '@solar-icons/react/bold-duotone';
import { AgentConfig, CallLog, SipSettings, UserSession, VoiceId } from '../../types';
import { VoiceSimulator } from '../../lib/speechSynth';
import { VOXI_CONTACTS, TelegramIcon } from '../../lib/contacts';
import { StatCard } from '@/components/motion';

interface SimpleOverviewTabProps {
  user: UserSession;
  agent: AgentConfig;
  callLogs: CallLog[];
  sipSettings: SipSettings;
  onNavigateTab: (tab: 'overview' | 'leads' | 'billing') => void;
  onOpenVoiceTest: () => void;
  onToggleActive: () => void;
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
  onNavigateTab,
  onOpenVoiceTest,
  onToggleActive,
}) => {
  const [playingCallId, setPlayingCallId] = useState<string | null>(null);
  const playbackRunRef = useRef(0);

  useEffect(() => {
    return () => {
      playbackRunRef.current += 1;
      VoiceSimulator.stop();
    };
  }, []);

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
  const creditLimitByn = 100;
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
        subtitle: 'Перехваченные вызовы · отклик ~0.5 сек',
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

  return (
    <div className="space-y-5">
      {isSuspended && (
        <div
          role="alert"
          className="p-5 rounded-[20px] bg-[#FFF5F3] border border-[#FE432A]/40 text-[#7F1D1D] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="space-y-1">
            <div className="font-display text-[15px] font-bold text-black">
              Достигнут лимит постоплаты (100 BYN) — перехват звонков на паузе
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
                  ? 'Пауза · порог 100 BYN'
                  : 'Поставлен на паузу'}
              </span>

              <span className="font-mono text-[11px] text-white/60">
                Голос: {agent.voice === 'maxim' ? 'Максим' : 'Анна'} · 0.65 BYN/мин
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

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-center shrink-0">
            <button
              type="button"
              onClick={onOpenVoiceTest}
              className="min-h-[42px] px-5 rounded-full bg-[#6BFF91] hover:bg-[#52F07A] text-black text-[13px] font-semibold flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Radio className="w-4 h-4" />
              <span>Послушать бота</span>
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
                : 'Включить линию'}
            </button>
          </div>
        </div>
      </div>

      {/* 2. KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="p-5 rounded-[20px] bg-[#F5F5F5] border border-black/[0.06] flex flex-col justify-between gap-3">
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
          className="p-5 rounded-[20px] bg-white hover:bg-[#F5F5F5] border border-black/[0.08] text-left flex flex-col justify-between gap-3 transition-colors group cursor-pointer"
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
          className="p-5 rounded-[20px] bg-white hover:bg-[#F5F5F5] border border-black/[0.08] text-left flex flex-col justify-between gap-3 transition-colors group cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-semibold text-[#525252]">К оплате за месяц</span>
            <Clock className="w-4 h-4 text-black/45" />
          </div>
          <div>
            <div className="font-display text-3xl font-bold text-black tracking-[-0.035em] tabular-nums">
              {unpaidDebtByn.toFixed(2)}{' '}
              <span className="text-base font-mono font-semibold text-[#737373]">/ 100 BYN</span>
            </div>
            <div className="text-[12px] text-[#737373] mt-1 flex items-center justify-between gap-2">
              <span className="truncate">0 BYN/мес · 0.65 BYN/мин по факту</span>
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
      <section className="p-5 sm:p-6 rounded-[22px] bg-[#F5F5F5] border border-black/[0.06] space-y-3.5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-[17px] font-bold text-black tracking-[-0.02em]">
            Последние перехваченные звонки
          </h2>

          {callLogs.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigateTab('leads')}
              className="min-h-[36px] px-3.5 rounded-full bg-white hover:bg-black hover:text-white border border-black/[0.08] text-black text-[12px] font-semibold flex items-center gap-1 transition-colors cursor-pointer shrink-0"
            >
              <span>Все звонки ({callLogs.length})</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="space-y-2">
          {recentCalls.length === 0 ? (
            <div className="py-8 px-4 rounded-[16px] bg-white border border-black/[0.06] text-center space-y-3">
              <p className="text-[13px] text-[#525252] max-w-md mx-auto">
                Пока перехваченных звонков не было. Как только ваш администратор не успеет снять трубку или поступит вечерний звонок — запись сразу появится здесь и в вашем Telegram.
              </p>
              <button
                type="button"
                onClick={onOpenVoiceTest}
                className="min-h-[40px] px-5 rounded-full bg-black hover:bg-[#171717] text-white text-[12px] font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Radio className="w-4 h-4 text-[#6BFF91]" />
                <span>Проверить ответ бота</span>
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
                    aria-label={playingCallId === call.id ? 'Остановить озвучку' : 'Озвучить расшифровку диалога'}
                    className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                      playingCallId === call.id
                        ? 'bg-black text-[#6BFF91]'
                        : 'bg-[#F5F5F5] text-black hover:bg-black hover:text-white'
                    }`}
                    title="Озвучить расшифровку диалога (аудио по 99-З не хранится)"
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
                    {/^\d{4}-\d{2}-\d{2}\s+(.+)$/.exec(call.timestamp)?.[1] || call.timestamp}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* 5. Turnkey Support Strip (Need price list or schedule change? Write engineer in 1 click) */}
      <div className="p-4 sm:p-5 rounded-[18px] bg-white border border-black/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[13px]">
        <div className="flex items-start sm:items-center gap-3">
          <span className="w-8 h-8 rounded-full bg-[#6BFF91]/30 text-black flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-4 h-4" />
          </span>
          <div>
            <div className="font-semibold text-black">Сопровождение «под ключ» включено (0 BYN)</div>
            <p className="text-[12px] text-[#525252]">
              Поменялись цены, график работы или акции? Напишите персональному инженеру — обновим сценарий за 10 минут.
            </p>
          </div>
        </div>
        <a
          href={VOXI_CONTACTS.telegramUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-[40px] px-4 rounded-full bg-[#F5F5F5] hover:bg-black hover:text-white text-black text-[12.5px] font-semibold inline-flex items-center justify-center gap-2 transition-colors shrink-0"
        >
          <TelegramIcon size={14} />
          <span>Написать инженеру</span>
        </a>
      </div>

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
