import React, { useState } from 'react';
import {
  PlatformAdminStats,
  PlatformClient,
  PlatformTelephonyLog,
} from '../../lib/adminData';

interface AdminTelephonyTabProps {
  telephonyLogs: PlatformTelephonyLog[];
  clients: PlatformClient[];
  platformStats: PlatformAdminStats | null;
  isClearingTestCalls: boolean;
  onClearTestCalls: () => void;
  onDeleteCall: (callId: string) => void;
  onOpenClientConfigurator: (client: PlatformClient) => void;
}

export const AdminTelephonyTab: React.FC<AdminTelephonyTabProps> = ({
  telephonyLogs,
  clients,
  platformStats,
  isClearingTestCalls,
  onClearTestCalls,
  onDeleteCall,
  onOpenClientConfigurator,
}) => {
  const [telephonyFilter, setTelephonyFilter] = useState<
    'all' | 'lead_captured' | 'consultation' | 'transferred' | 'amd_filtered' | 'spam'
  >('all');
  const [telephonyClientFilter, setTelephonyClientFilter] = useState<string>('all');
  const [expandedTelephonyId, setExpandedTelephonyId] = useState<string | null>(null);
  const [showTestTelephony, setShowTestTelephony] = useState<boolean>(false);

  const testCallsCount = telephonyLogs.filter((l) => l.isTest).length;
  const scopedByTest = showTestTelephony ? telephonyLogs : telephonyLogs.filter((l) => !l.isTest);
  const scopedLogs =
    telephonyClientFilter === 'all'
      ? scopedByTest
      : scopedByTest.filter((l) => l.clientId === telephonyClientFilter);
  const visibleLogs = scopedLogs.filter((l) => telephonyFilter === 'all' || l.status === telephonyFilter);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-[22px] font-bold tracking-[-0.025em] text-[#14141A]">
            Мониторинг телефонии и качества диалогов
          </h2>
          <p className="text-xs text-[#6B7280] mt-0.5">
            Последние 150 вызовов • Всего реальных в БД: {platformStats ? platformStats.totalRealCalls : scopedByTest.length} • Лимит 5 мин на вызов
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <select
            aria-label="Фильтр по компании"
            value={telephonyClientFilter}
            onChange={(e) => setTelephonyClientFilter(e.target.value)}
            className="px-3 py-1.5 rounded-full bg-white border border-[#E6E8F0] text-xs font-medium text-[#14141A] focus:outline-none focus:border-[#2F44FF]"
          >
            <option value="all">Все компании ({clients.length})</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.companyName}
              </option>
            ))}
          </select>

          {testCallsCount > 0 && (
            <>
              <button
                type="button"
                onClick={() => setShowTestTelephony((v) => !v)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                  showTestTelephony
                    ? 'bg-[#14141A] text-white border-[#14141A]'
                    : 'bg-white text-[#525866] border-[#E6E8F0] hover:text-[#14141A]'
                }`}
              >
                {showTestTelephony ? `Скрыть тестовые (${testCallsCount})` : `Показать тестовые (${testCallsCount})`}
              </button>
              <button
                type="button"
                disabled={isClearingTestCalls}
                onClick={onClearTestCalls}
                className="px-3 py-1.5 rounded-full text-xs font-semibold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 transition-colors cursor-pointer disabled:opacity-50"
              >
                {isClearingTestCalls ? 'Очистка…' : 'Очистить тесты'}
              </button>
            </>
          )}
          <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-full bg-white border border-[#E6E8F0]">
            {[
              { id: 'all' as const, label: `Все (${scopedLogs.length})` },
              {
                id: 'lead_captured' as const,
                label: `Заявки (${scopedLogs.filter((l) => l.status === 'lead_captured').length})`,
              },
              {
                id: 'consultation' as const,
                label: `Консультации (${scopedLogs.filter((l) => l.status === 'consultation').length})`,
              },
              {
                id: 'transferred' as const,
                label: `Перевод (${scopedLogs.filter((l) => l.status === 'transferred').length})`,
              },
              {
                id: 'amd_filtered' as const,
                label: `AMD (${scopedLogs.filter((l) => l.status === 'amd_filtered').length})`,
              },
              {
                id: 'spam' as const,
                label: `Спам (${scopedLogs.filter((l) => l.status === 'spam').length})`,
              },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setTelephonyFilter(f.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  telephonyFilter === f.id
                    ? 'bg-[#2F44FF] text-white shadow-[0_6px_14px_-6px_rgba(47,68,255,0.7)]'
                    : 'text-[#6B7280] hover:text-[#14141A]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="bg-white border border-[#E6E8F0] rounded-[22px] overflow-hidden shadow-[0_10px_28px_-20px_rgba(20,20,26,0.14)] divide-y divide-[#ECEEF5]">
        {visibleLogs.length === 0 ? (
          <div className="p-10 text-center text-xs text-[#717684]">
            {scopedLogs.length === 0 && testCallsCount > 0
              ? 'Реальных телефонных вызовов пока нет (есть только браузерные тесты).'
              : 'Звонков по выбранному фильтру пока нет.'}
          </div>
        ) : (
          visibleLogs.map((log) => {
            const isExpanded = expandedTelephonyId === log.id;
            const matchedClient = clients.find((c) => c.id === log.clientId);
            const cd = log.capturedData || {};
            const hasTranscript = Array.isArray(log.transcript) && log.transcript.length > 0;
            const statusMeta =
              log.status === 'lead_captured'
                ? { label: 'Заявка зафиксирована', cls: 'bg-[#E7F8EE] text-[#16804A]' }
                : log.status === 'transferred'
                ? { label: 'Перевод на менеджера', cls: 'bg-[#EEF0FF] text-[#2F44FF]' }
                : log.status === 'amd_filtered'
                ? { label: 'AMD: робот отсечен', cls: 'bg-[#FEF3DC] text-[#B26A00]' }
                : log.status === 'spam'
                ? { label: 'Спам', cls: 'bg-rose-50 text-rose-700' }
                : { label: 'Консультация', cls: 'bg-[#F4F5FA] text-[#525866]' };
            return (
              <div key={log.id} className="p-4 sm:p-5 space-y-3 text-xs hover:bg-[#F7F8FC]/60 transition-colors">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-[#14141A] text-sm">{log.companyName}</span>
                      <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold bg-[#EEF0FF] text-[#2F44FF]">
                        {log.assistantVoice === 'anna' ? 'Голос: Анна' : 'Голос: Максим'}
                      </span>
                      {log.isTest && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#F4F5FA] text-[#525866] border border-[#E6E8F0]">
                          Тест в браузере
                        </span>
                      )}
                      {cd.telegramSent === true && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#E7F8EE] text-[#16804A]">
                          TG ✓
                        </span>
                      )}
                      {cd.telegramSent === false && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-50 text-rose-700">
                          TG ✕
                        </span>
                      )}
                      {cd.crmWebhookSent === true && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#E7F8EE] text-[#16804A]">
                          CRM ✓
                        </span>
                      )}
                      {cd.callerSmsSent === true && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#E7F8EE] text-[#16804A]">
                          SMS ✓
                        </span>
                      )}
                      <span className="text-[#717684] text-[11px] font-mono">{log.timestamp}</span>
                    </div>
                    <div className="text-[#525866]">
                      Звонок от:{' '}
                      <span className="font-semibold text-[#14141A]">
                        {log.callerName ? `${log.callerName} · ` : ''}
                        {log.callerPhone}
                      </span>{' '}
                      • Транк: {log.sipTrunk} • Длительность: {log.durationSeconds} сек
                    </div>
                    <p className="text-[#525866] text-xs bg-[#F7F8FC] p-3 rounded-[14px] border border-[#ECEEF5] mt-2">
                      «{log.transcriptSnippet}»
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setExpandedTelephonyId(isExpanded ? null : log.id)}
                        className="px-3 py-1 rounded-full bg-[#F4F5FA] hover:bg-[#14141A] text-[#14141A] hover:text-white text-[11px] font-semibold transition-colors cursor-pointer"
                      >
                        {isExpanded
                          ? 'Скрыть стенограмму и детали'
                          : hasTranscript
                          ? `Открыть стенограмму (${log.transcript!.length} реплик)`
                          : 'Показать детали звонка'}
                      </button>
                      {matchedClient && (
                        <button
                          type="button"
                          onClick={() => onOpenClientConfigurator(matchedClient)}
                          className="px-3 py-1 rounded-full bg-[#EEF0FF] hover:bg-[#dfe3ff] text-[#2F44FF] text-[11px] font-semibold transition-colors cursor-pointer"
                        >
                          Настроить бота →
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteCall(log.id)}
                        className="px-2.5 py-1 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-semibold transition-colors cursor-pointer"
                        title="Удалить ошибочную или тестовую запись звонка"
                      >
                        Удалить
                      </button>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="font-bold text-[#14141A] text-sm font-mono tabular-nums">
                      {log.costByn > 0
                        ? `+${log.costByn.toFixed(2)} BYN`
                        : log.status === 'amd_filtered'
                        ? '0.00 BYN (AMD)'
                        : '0.00 BYN (бесплатно)'}
                    </div>
                    <span className={`inline-block mt-1.5 px-2.5 py-1 rounded-full text-[10.5px] font-semibold ${statusMeta.cls}`}>
                      {statusMeta.label}
                    </span>
                  </div>
                </div>

                {isExpanded && (
                  <div className="p-4 rounded-[16px] bg-[#F7F8FC] border border-[#E6E8F0] space-y-3">
                    {(cd.service || cd.objectOrTopic || cd.preferredDate || cd.qualificationAnswers || cd.assignedAgentName) && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11.5px] bg-white p-3 rounded-[12px] border border-[#ECEEF5]">
                        <div>
                          <span className="text-[#717684] block text-[10px] uppercase font-mono">Услуга / Объект</span>
                          <strong className="text-[#14141A]">{String(cd.objectOrTopic || cd.service || '—')}</strong>
                        </div>
                        <div>
                          <span className="text-[#717684] block text-[10px] uppercase font-mono">Желаемое время</span>
                          <strong className="text-[#14141A]">
                            {[cd.preferredDate, cd.preferredTime].filter(Boolean).join(' ') || '—'}
                          </strong>
                        </div>
                        <div>
                          <span className="text-[#717684] block text-[10px] uppercase font-mono">Ответственный / Оценка</span>
                          <strong className="text-[#14141A]">
                            {cd.assignedAgentName ? String(cd.assignedAgentName) : 'Общий поток'}
                            {log.dealValueByn && log.dealValueByn > 0 ? ` · ${log.dealValueByn} BYN` : ''}
                          </strong>
                        </div>
                        {cd.qualificationAnswers && (
                          <div className="sm:col-span-3 pt-1 border-t border-[#ECEEF5]">
                            <span className="text-[#717684] text-[10px] uppercase font-mono">Детали квалификации: </span>
                            <span className="text-[#14141A]">{String(cd.qualificationAnswers)}</span>
                          </div>
                        )}
                      </div>
                    )}

                    {hasTranscript ? (
                      <div className="space-y-2 max-h-72 overflow-y-auto pr-1 voxi-scroll">
                        {log.transcript!.map((turn, idx) => {
                          const isBot = turn.speaker === 'assistant';
                          return (
                            <div key={idx} className={`flex flex-col ${isBot ? 'items-start' : 'items-end'}`}>
                              <span className="text-[10px] font-mono text-[#717684] mb-0.5">
                                {isBot ? 'Бот Voxi' : 'Абонент'}
                                {turn.time ? ` · ${turn.time}` : ''}
                              </span>
                              <div
                                className={`px-3 py-2 rounded-[12px] max-w-[85%] leading-relaxed ${
                                  isBot
                                    ? 'bg-white text-[#14141A] border border-[#E6E8F0]'
                                    : 'bg-[#14141A] text-white'
                                }`}
                              >
                                {turn.text}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="text-[11.5px] text-[#717684]">
                        Текстовая стенограмма по репликам для этого вызова отсутствует.
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
