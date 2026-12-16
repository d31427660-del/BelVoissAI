import React, { useState, useRef, useEffect } from 'react';
import {
  PhoneCallingRoundedIcon as Phone,
  SendSquareIcon as Send,
  CheckCircleIcon as CheckCircle2,
  CopyIcon as Copy,
  MagnifierIcon as Search,
  AltArrowDownIcon as ChevronDown,
  CalendarIcon,
  ClockCircleIcon as Clock,
  ChatRoundDotsIcon as MessageSquare,
  DisketteIcon as Save,
  SoundwaveCircleIcon as Radio,
  SettingsIcon
} from '@solar-icons/react/bold-duotone';
import { CallLog, AgentConfig, TelegramSettings, WebhookSettings } from '../../types';
import { sendTestTelegramCard } from '../../lib/voiceEngineService';
import { YclientsService } from '../../lib/yclientsService';
import { ispFetchCallLogs, ispUpdateCallLeadStatus } from '../../lib/ispDbClient';
import { FieldLabel } from './FieldHelp';

interface LeadsTabProps {
  callLogs: CallLog[];
  totalCallsCount?: number;
  agent: AgentConfig;
  onSaveAgent: (agent: AgentConfig) => Promise<void> | void;
  telegramSettings: TelegramSettings;
  onSaveTelegram: (settings: TelegramSettings) => Promise<void> | void;
  webhookSettings?: WebhookSettings;
  onSaveWebhook?: (settings: WebhookSettings) => Promise<void> | void;
  onOpenVoiceTest?: () => void;
  allowIntegrationSettings?: boolean;
  defaultOpenIntegrations?: boolean;
}

const nativeSwitchAttr = { switch: '' } as React.InputHTMLAttributes<HTMLInputElement>;

export const LeadsTab: React.FC<LeadsTabProps> = ({
  callLogs,
  totalCallsCount,
  agent,
  onSaveAgent,
  telegramSettings,
  onSaveTelegram,
  webhookSettings,
  onSaveWebhook,
  onOpenVoiceTest,
  allowIntegrationSettings = false,
  defaultOpenIntegrations = false,
}) => {
  const [isIntegrationsOpen, setIsIntegrationsOpen] = useState(defaultOpenIntegrations);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const tgInputRef = useRef<HTMLInputElement>(null);

  const [localTg, setLocalTg] = useState<TelegramSettings>(telegramSettings);
  const [isTestingTg, setIsTestingTg] = useState(false);
  const [tgTestResult, setTgTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  // CRM & Webhook integration states
  const [yclientsCompanyId, setYclientsCompanyId] = useState(
    agent.yclientsConfig?.yclientsCompanyId ||
      (agent.yclientsConfig?.platform === 'yclients' ? agent.yclientsConfig?.companyId || '' : '')
  );
  const [partnerToken, setPartnerToken] = useState(
    agent.yclientsConfig?.yclientsPartnerToken ||
      (agent.yclientsConfig?.platform === 'yclients' ? agent.yclientsConfig?.partnerToken || '' : '')
  );
  const [googleCalendarId, setGoogleCalendarId] = useState(
    agent.yclientsConfig?.googleCalendarId ||
      (agent.yclientsConfig?.platform === 'google_calendar' ? agent.yclientsConfig?.companyId || '' : '')
  );
  const [googleOAuthToken, setGoogleOAuthToken] = useState(
    agent.yclientsConfig?.googleOAuthToken ||
      (agent.yclientsConfig?.platform === 'google_calendar' ? agent.yclientsConfig?.partnerToken || '' : '')
  );
  const [calendarTestResult, setCalendarTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [isTestingCalendar, setIsTestingCalendar] = useState(false);
  const [webhookUrl, setWebhookUrl] = useState(webhookSettings?.webhookUrl || '');
  const [webhookEnabled, setWebhookEnabled] = useState(webhookSettings?.isEnabled ?? false);

  // SMS follow-up states
  const [smsFollowUpEnabled, setSmsFollowUpEnabled] = useState<boolean>(
    agent.callerNotification?.isEnabled ?? false
  );
  const [smsProvider, setSmsProvider] = useState<'sms_by' | 'rocketsms' | 'viber_business'>(
    agent.callerNotification?.provider === 'rocketsms' || agent.callerNotification?.provider === 'viber_business'
      ? agent.callerNotification.provider
      : 'sms_by'
  );
  const [smsApiKey, setSmsApiKey] = useState(agent.callerNotification?.apiKey || '');
  const [smsApiLogin, setSmsApiLogin] = useState(agent.callerNotification?.apiLogin || '');
  const [smsSenderName, setSmsSenderName] = useState(agent.callerNotification?.senderName || 'Voxi');
  const [smsWebhookUrl, setSmsWebhookUrl] = useState(agent.callerNotification?.webhookUrl || '');
  const [smsTemplate, setSmsTemplate] = useState(
    agent.callerNotification?.template ||
      'Здравствуйте, {ИМЯ}! Вы записаны в {КОМПАНИЯ} на {ВРЕМЯ}. Наш адрес: {АДРЕС}. Ждём вас!'
  );

  useEffect(() => {
    setLocalTg(telegramSettings);
  }, [telegramSettings]);

  useEffect(() => {
    setWebhookUrl(webhookSettings?.webhookUrl || '');
    setWebhookEnabled(webhookSettings?.isEnabled ?? false);
  }, [webhookSettings]);

  useEffect(() => {
    setSmsFollowUpEnabled(agent.callerNotification?.isEnabled ?? false);
    if (agent.callerNotification) {
      if (
        agent.callerNotification.provider === 'sms_by' ||
        agent.callerNotification.provider === 'rocketsms' ||
        agent.callerNotification.provider === 'viber_business'
      ) {
        setSmsProvider(agent.callerNotification.provider);
      }
      setSmsApiKey(agent.callerNotification.apiKey || '');
      setSmsApiLogin(agent.callerNotification.apiLogin || '');
      setSmsSenderName(agent.callerNotification.senderName || 'Voxi');
      setSmsWebhookUrl(agent.callerNotification.webhookUrl || '');
      if (agent.callerNotification.template) {
        setSmsTemplate(agent.callerNotification.template);
      }
    }
    if (agent.yclientsConfig) {
      setYclientsCompanyId(
        agent.yclientsConfig.yclientsCompanyId ||
          (agent.yclientsConfig.platform === 'yclients' ? agent.yclientsConfig.companyId || '' : '')
      );
      setPartnerToken(
        agent.yclientsConfig.yclientsPartnerToken ||
          (agent.yclientsConfig.platform === 'yclients' ? agent.yclientsConfig.partnerToken || '' : '')
      );
      setGoogleCalendarId(
        agent.yclientsConfig.googleCalendarId ||
          (agent.yclientsConfig.platform === 'google_calendar' ? agent.yclientsConfig.companyId || '' : '')
      );
      setGoogleOAuthToken(
        agent.yclientsConfig.googleOAuthToken ||
          (agent.yclientsConfig.platform === 'google_calendar' ? agent.yclientsConfig.partnerToken || '' : '')
      );
    }
  }, [agent]);

  // Filter & Search states
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unhandled' | 'lead_captured' | 'consultation' | 'forwarded'>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [showTestCalls, setShowTestCalls] = useState(false);
  const [expandedCallId, setExpandedCallId] = useState<string | null>(null);
  const [copiedPhoneId, setCopiedPhoneId] = useState<string | null>(null);
  const [handledOverrides, setHandledOverrides] = useState<Record<string, 'new' | 'in_progress' | 'done'>>({});
  const [extraLogs, setExtraLogs] = useState<CallLog[]>([]);
  const [serverFilteredLogs, setServerFilteredLogs] = useState<CallLog[] | null>(null);
  const [loadedPage, setLoadedPage] = useState(1);
  const [serverHasMore, setServerHasMore] = useState<boolean>(() =>
    Boolean(totalCallsCount && totalCallsCount > callLogs.length)
  );
  const [serverTotal, setServerTotal] = useState<number | null>(totalCallsCount ?? null);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  const isDateFiltered = Boolean(dateFrom || dateTo);

  useEffect(() => {
    if (!isDateFiltered) {
      setServerFilteredLogs(null);
      setLoadedPage(1);
      setServerTotal(totalCallsCount ?? null);
      setServerHasMore(Boolean(totalCallsCount && totalCallsCount > callLogs.length + extraLogs.length));
      return;
    }
    if (allowIntegrationSettings) return;
    let cancelled = false;
    setIsLoadingMore(true);
    ispFetchCallLogs({
      page: 1,
      limit: 50,
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
      includeTests: showTestCalls,
    })
      .then((res) => {
        if (cancelled) return;
        if (res.ok) {
          setServerFilteredLogs(res.callLogs);
          setLoadedPage(1);
          setServerTotal(res.total);
          setServerHasMore(res.hasMore);
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoadingMore(false);
      });
    return () => {
      cancelled = true;
    };
  }, [dateFrom, dateTo, showTestCalls, allowIntegrationSettings]);

  const handleLoadMoreCalls = async () => {
    if (isLoadingMore || allowIntegrationSettings) return;
    setIsLoadingMore(true);
    try {
      const nextPage = loadedPage + 1;
      const res = await ispFetchCallLogs({
        page: nextPage,
        limit: 50,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        includeTests: showTestCalls,
      });
      if (res.ok) {
        if (isDateFiltered) {
          setServerFilteredLogs((prev) => {
            const existing = new Set((prev || []).map((c) => c.id));
            return [...(prev || []), ...res.callLogs.filter((c) => !existing.has(c.id))];
          });
        } else {
          setExtraLogs((prev) => {
            const existing = new Set([...callLogs, ...prev].map((c) => c.id));
            return [...prev, ...res.callLogs.filter((c) => !existing.has(c.id))];
          });
        }
        setLoadedPage(nextPage);
        setServerTotal(res.total);
        setServerHasMore(res.hasMore);
      }
    } finally {
      setIsLoadingMore(false);
    }
  };

  const getHandledStatus = (log: CallLog): 'new' | 'in_progress' | 'done' =>
    handledOverrides[log.id] ?? log.handledStatus ?? 'new';

  const handleCycleHandledStatus = async (log: CallLog) => {
    const cur = getHandledStatus(log);
    const next: 'new' | 'in_progress' | 'done' =
      cur === 'new' ? 'in_progress' : cur === 'in_progress' ? 'done' : 'new';
    setHandledOverrides((prev) => ({ ...prev, [log.id]: next }));
    const ok = await ispUpdateCallLeadStatus(log.id, next);
    if (!ok) {
      setHandledOverrides((prev) => ({ ...prev, [log.id]: cur }));
    }
  };

  const handleExportCsv = () => {
    const csvEsc = (v: unknown) => {
      const s = String(v ?? '').replace(/\r?\n/g, ' ').replace(/"/g, '""');
      return `"${s}"`;
    };
    const header = [
      'Дата и время',
      'Имя клиента',
      'Телефон',
      'Статус звонка',
      'Обработка',
      'Услуга / Объект',
      'Желаемое время',
      'Сумма (BYN)',
      'Длительность (сек)',
      'Резюме',
    ];
    const rows = filteredLogs.map((l) => [
      l.timestamp,
      l.callerName || l.capturedData?.clientName || 'Клиент',
      l.callerNumber,
      l.status,
      getHandledStatus(l) === 'done'
        ? 'Обработан'
        : getHandledStatus(l) === 'in_progress'
        ? 'В работе'
        : 'Новый',
      l.capturedData?.objectOrTopic || l.capturedData?.service || '',
      l.bookedSlot
        ? `${l.bookedSlot.date || ''} ${l.bookedSlot.time || ''}`.trim()
        : l.capturedData?.preferredDate || '',
      l.dealValueByn > 0 ? l.dealValueByn.toFixed(2) : '',
      l.durationSeconds,
      l.summary || '',
    ]);
    const csvContent =
      '\uFEFF' + [header.map(csvEsc).join(';'), ...rows.map((r) => r.map(csvEsc).join(';'))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `voxi-leads-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleCopyPhone = (id: string, phone: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      void navigator.clipboard?.writeText(phone)?.catch(() => {});
      setCopiedPhoneId(id);
      setTimeout(() => setCopiedPhoneId(null), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSaveIntegrations = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setIsSavingSettings(true);

    try {
      await onSaveTelegram(localTg);

      const hasGoogle = Boolean(googleCalendarId.trim() && googleOAuthToken.trim());
      const hasYclients = Boolean(partnerToken.trim() && yclientsCompanyId.trim());
      const nextPlatform =
        hasGoogle && !hasYclients
          ? 'google_calendar'
          : hasYclients || partnerToken.trim()
          ? 'yclients'
          : googleCalendarId.trim()
          ? 'google_calendar'
          : 'none';

      await onSaveAgent({
        ...agent,
        callerNotification: {
          ...(agent.callerNotification || {
            sendMapLink: false,
            notifyOnlyOnLead: true,
          }),
          isEnabled: smsFollowUpEnabled,
          channel: smsProvider === 'viber_business' ? 'viber' : 'sms',
          provider: smsProvider,
          apiKey: smsApiKey.trim(),
          apiLogin: smsApiLogin.trim(),
          senderName: smsSenderName.trim() || 'Voxi',
          webhookUrl: smsWebhookUrl.trim(),
          template:
            smsTemplate.trim() ||
            'Здравствуйте, {ИМЯ}! Вы записаны в {КОМПАНИЯ} на {ВРЕМЯ}. Наш адрес: {АДРЕС}. Ждём вас!',
        },
        yclientsConfig: {
          isEnabled: Boolean(hasYclients || hasGoogle || googleCalendarId.trim()),
          partnerToken: nextPlatform === 'google_calendar' ? googleOAuthToken.trim() : partnerToken.trim(),
          companyId:
            nextPlatform === 'google_calendar' ? googleCalendarId.trim() : yclientsCompanyId.trim(),
          yclientsCompanyId: yclientsCompanyId.trim(),
          yclientsPartnerToken: partnerToken.trim(),
          googleCalendarId: googleCalendarId.trim(),
          googleOAuthToken: googleOAuthToken.trim(),
          platform: nextPlatform,
          autoBookSlots: agent.yclientsConfig?.autoBookSlots ?? false,
          notifyClientSms: agent.yclientsConfig?.notifyClientSms ?? false,
          liveSlotCheckingEnabled: agent.yclientsConfig?.liveSlotCheckingEnabled ?? true
        },
        updatedAt: new Date().toISOString()
      });

      if (onSaveWebhook) {
        await onSaveWebhook({
          webhookUrl: webhookUrl.trim(),
          secretKey: webhookSettings?.secretKey || '',
          isEnabled: Boolean(webhookUrl.trim() && webhookEnabled),
          sendFormat: webhookSettings?.sendFormat || 'json_standard'
        });
      }
    } catch {
      // Handled by toast in DashboardLayout
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleTestCalendar = async (platform: 'yclients' | 'google_calendar') => {
    setIsTestingCalendar(true);
    setCalendarTestResult(null);
    const companyId = platform === 'google_calendar' ? googleCalendarId.trim() : yclientsCompanyId.trim();
    const token = platform === 'google_calendar' ? googleOAuthToken.trim() : partnerToken.trim();
    const res = await YclientsService.testConnection(platform, companyId, token);
    setIsTestingCalendar(false);
    setCalendarTestResult(res);
  };

  const handleTestTelegram = async () => {
    setIsTestingTg(true);
    setTgTestResult(null);
    const res = await sendTestTelegramCard({
      botToken: localTg.botToken || undefined,
      chatId: localTg.chatId || '',
      companyName: agent.companyName
    });
    setIsTestingTg(false);
    setTgTestResult(res);
  };

  const isTestCall = (log: CallLog) =>
    Boolean(log.isTest || log.id.startsWith('call-live-') || log.id.startsWith('test-'));

  const mergedLogs = React.useMemo(() => {
    if (serverFilteredLogs !== null) return serverFilteredLogs;
    if (extraLogs.length === 0) return callLogs;
    const seen = new Set(callLogs.map((c) => c.id));
    return [...callLogs, ...extraLogs.filter((c) => !seen.has(c.id))];
  }, [callLogs, extraLogs, serverFilteredLogs]);

  const realLogs = mergedLogs.filter((c) => !isTestCall(c));
  const testLogsCount = mergedLogs.length - realLogs.length;
  const sourceLogs = showTestCalls ? mergedLogs : realLogs;

  const filteredLogs = sourceLogs.filter((log) => {
    const q = searchQuery.toLowerCase().trim();
    const callerNum = (log.callerNumber || '').toLowerCase();
    const callerName = (log.callerName || '').toLowerCase();
    const summary = (log.summary || '').toLowerCase();
    const service = (log.capturedData?.service || '').toLowerCase();

    const matchesQuery =
      !q ||
      callerNum.includes(q) ||
      callerName.includes(q) ||
      summary.includes(q) ||
      service.includes(q);

    const matchesStatus =
      statusFilter === 'all'
        ? true
        : statusFilter === 'unhandled'
        ? getHandledStatus(log) !== 'done'
        : log.status === statusFilter;

    const logDate = (log.timestamp || '').slice(0, 10);
    const matchesDateFrom = !dateFrom || !logDate || logDate >= dateFrom;
    const matchesDateTo = !dateTo || !logDate || logDate <= dateTo;

    return matchesQuery && matchesStatus && matchesDateFrom && matchesDateTo;
  });

  const totalLeadsCount = realLogs.filter((c) => c.status === 'lead_captured').length;
  const consultationsCount = realLogs.filter((c) => c.status === 'consultation').length;
  const forwardedCount = realLogs.filter((c) => c.status === 'forwarded').length;
  const unhandledCount = realLogs.filter((c) => getHandledStatus(c) !== 'done').length;
  const totalRevenueByn = realLogs.reduce((sum, c) => sum + (c.dealValueByn || 0), 0);
  const isTelegramReady = Boolean(localTg.isEnabled && localTg.chatId?.trim());

  return (
    <div className="space-y-5">
      {/* 1. Compact Header + Delivery Settings Trigger */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 pb-4 border-b border-black/[0.08]">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-[-0.03em] text-black">
            Заявки со звонков
          </h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-[#525252] mt-1">
            <span>
              Всего: <strong className="text-black font-mono">{realLogs.length}</strong>
            </span>
            <span>·</span>
            <span>
              С записью: <strong className="text-black font-mono">{totalLeadsCount}</strong>
            </span>
            {totalRevenueByn > 0 && (
              <>
                <span>·</span>
                <span>
                  Сумма: <strong className="text-black font-mono">{totalRevenueByn.toLocaleString('ru-RU')} BYN</strong>
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
          {filteredLogs.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="min-h-[40px] px-4 rounded-full border border-black/[0.12] bg-white hover:bg-[#F5F5F5] text-black text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Выгрузить текущий список звонков и заявок в Excel (CSV)"
            >
              <span>Скачать CSV</span>
            </button>
          )}

          {allowIntegrationSettings && (
            <button
              type="button"
              aria-expanded={isIntegrationsOpen}
              aria-controls="leads-integrations-panel"
              onClick={() => setIsIntegrationsOpen((prev) => !prev)}
              className={`min-h-[40px] px-4 rounded-full border text-[12.5px] font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer ${
                isIntegrationsOpen
                  ? 'bg-black text-white border-black'
                  : 'bg-white hover:bg-[#F5F5F5] text-black border-black/[0.12]'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  isTelegramReady ? 'bg-[#16A34A]' : 'bg-[#D8E738]'
                }`}
              />
              <SettingsIcon className="w-4 h-4 shrink-0" />
              <span>{isTelegramReady ? 'Telegram, YCLIENTS и CRM' : 'Настроить Telegram и CRM'}</span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isIntegrationsOpen ? 'rotate-180' : ''}`} />
            </button>
          )}
        </div>
      </div>

      {/* Subtle 1-line Telegram nudge when unconfigured and panel is closed (admin only) */}
      {allowIntegrationSettings && !isTelegramReady && !isIntegrationsOpen && (
        <div className="px-4 py-3 rounded-[16px] bg-[#F5F5F5] border border-black/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-[12.5px]">
          <div className="flex items-center gap-2.5 text-[#404040]">
            <Send className="w-4 h-4 text-black shrink-0" />
            <span>
              Подключите Telegram клиента, чтобы мгновенно доставлять имя, телефон и услугу после каждого перехваченного звонка.
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setLocalTg((prev) => ({ ...prev, isEnabled: true }));
              setIsIntegrationsOpen(true);
              setTimeout(() => tgInputRef.current?.focus(), 60);
            }}
            className="min-h-[34px] px-3.5 rounded-full bg-black hover:bg-[#171717] text-white text-[12px] font-semibold shrink-0 cursor-pointer self-start sm:self-auto"
          >
            Подключить за 30 сек
          </button>
        </div>
      )}

      {/* 2. On-Demand Delivery & CRM Settings Panel (admin only) */}
      {allowIntegrationSettings && isIntegrationsOpen && (
        <form
          id="leads-integrations-panel"
          aria-label="Настройки уведомлений и интеграций"
          onSubmit={handleSaveIntegrations}
          className="p-5 sm:p-6 rounded-[22px] bg-[#F5F5F5] border border-black/[0.1] space-y-5"
        >
          {/* Telegram Card */}
          <div className="p-4 sm:p-5 rounded-[18px] bg-white border border-black/[0.08] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-[10px] bg-[#0A0A0A] text-[#6BFF91] flex items-center justify-center shrink-0">
                  <Send className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="font-display text-[15px] font-bold text-black">
                    Мгновенные карточки лидов в Telegram
                  </h2>
                  <p className="text-[12px] text-[#737373]">
                    Доставка в личный чат или рабочую группу менеджеров
                  </p>
                </div>
              </div>

              <label htmlFor="tg-enabled-switch" className="inline-flex items-center gap-2 cursor-pointer select-none py-1">
                <input
                  id="tg-enabled-switch"
                  name="tgEnabled"
                  type="checkbox"
                  {...nativeSwitchAttr}
                  checked={localTg.isEnabled}
                  onChange={(e) => setLocalTg({ ...localTg, isEnabled: e.target.checked })}
                  className="w-4 h-4 accent-black cursor-pointer"
                />
                <span className="text-[12.5px] font-semibold text-black">Включено</span>
              </label>
            </div>

            {localTg.isEnabled && (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
                <div className="sm:col-span-8">
                  <FieldLabel
                    htmlFor="tg-chat-id"
                    label="Chat ID вашего Telegram"
                    required
                    helpTriggerLabel="Где взять ID?"
                    helpTitle="Как узнать свой ID в Telegram за 5 секунд"
                    helpText={'1. Откройте в Telegram бота @userinfobot (https://t.me/userinfobot) и нажмите «Старт».\n2. Бот пришлёт ваш цифровой ID (например: 419283746).\n3. Скопируйте цифры в это поле.'}
                    helpExample="419283746 (личный чат) или -100192837465 (группа)"
                  />
                  <input
                    ref={tgInputRef}
                    id="tg-chat-id"
                    name="telegramChatId"
                    type="text"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    value={localTg.chatId}
                    onChange={(e) => setLocalTg({ ...localTg, chatId: e.target.value })}
                    placeholder="Например: 419283746"
                    className="w-full px-4 py-2.5 min-h-[42px] rounded-[12px] bg-[#F5F5F5] focus:bg-white border border-black/[0.08] focus:border-black text-base sm:text-[13px] text-black font-mono focus:outline-none transition-colors"
                  />
                  <p className="text-[11.5px] text-[#737373] mt-1.5">
                    Узнать ID можно через бота{' '}
                    <a
                      href="https://t.me/userinfobot"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-black underline underline-offset-4"
                    >
                      @userinfobot
                    </a>
                    .
                  </p>
                </div>

                <div className="sm:col-span-4 sm:pt-[26px]">
                  <button
                    type="button"
                    onClick={handleTestTelegram}
                    disabled={isTestingTg || !localTg.chatId}
                    className="w-full min-h-[42px] px-4 rounded-full bg-black hover:bg-[#171717] text-white text-[12.5px] font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-35 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5 text-[#6BFF91]" />
                    <span>{isTestingTg ? 'Отправляем...' : 'Отправить тест'}</span>
                  </button>
                </div>
              </div>
            )}

            {tgTestResult && (
              <div
                role="status"
                className={`p-3 rounded-[12px] text-[12px] font-semibold flex items-center gap-2 border ${
                  tgTestResult.ok
                    ? 'bg-[#0A0A0A] text-white border-black'
                    : 'bg-[#FFF5F3] text-[#991B1B] border-[#FE432A]/40'
                }`}
              >
                <CheckCircle2
                  className={`w-4 h-4 shrink-0 ${tgTestResult.ok ? 'text-[#6BFF91]' : 'text-[#FE432A]'}`}
                />
                <span>{tgTestResult.message}</span>
              </div>
            )}
          </div>

          {/* SMS / Viber Follow-up Disclosure */}
          <details className="group rounded-[18px] bg-white border border-black/[0.08] overflow-hidden">
            <summary className="p-4 flex items-center justify-between gap-3 text-[13px] font-semibold text-black hover:bg-[#F5F5F5]/60 cursor-pointer list-none">
              <div className="flex items-center gap-2.5">
                <span>SMS / Viber визитка клиенту после звонка</span>
                {smsFollowUpEnabled && (
                  <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-[#6BFF91] text-black">
                    Вкл
                  </span>
                )}
              </div>
              <ChevronDown className="w-4 h-4 text-[#737373] transition-transform group-open:rotate-180 shrink-0" />
            </summary>

            <div className="p-4 pt-3 border-t border-black/[0.08] space-y-3.5">
              <label htmlFor="sms-followup-toggle" className="inline-flex items-center gap-2.5 cursor-pointer">
                <input
                  id="sms-followup-toggle"
                  name="smsFollowUpEnabled"
                  type="checkbox"
                  {...nativeSwitchAttr}
                  checked={smsFollowUpEnabled}
                  onChange={(e) => setSmsFollowUpEnabled(e.target.checked)}
                  className="w-4 h-4 accent-black cursor-pointer shrink-0"
                />
                <span className="text-[12.5px] font-medium text-black">
                  Отправлять клиенту SMS/Viber с адресом и временем записи
                </span>
              </label>

              {smsFollowUpEnabled && (
                <fieldset className="p-3.5 rounded-[14px] bg-[#F5F5F5] border border-black/[0.06] space-y-3">
                  <legend className="text-[11.5px] font-semibold text-black px-1">
                    Шлюз SMS / Viber
                  </legend>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <label htmlFor="sms-provider" className="block text-[11.5px] font-semibold text-black">
                        Провайдер
                      </label>
                      <select
                        id="sms-provider"
                        name="smsProvider"
                        value={smsProvider}
                        onChange={(e) =>
                          setSmsProvider(e.target.value as 'sms_by' | 'rocketsms' | 'viber_business')
                        }
                        className="w-full px-3 py-2 min-h-[40px] rounded-[10px] bg-white border border-black/[0.1] focus:border-black text-[12.5px] text-black focus:outline-none"
                      >
                        <option value="sms_by">SMS.by (Беларусь)</option>
                        <option value="rocketsms">RocketSMS.by (Беларусь)</option>
                        <option value="viber_business">Viber Business / Webhook</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="sms-sender-name" className="block text-[11.5px] font-semibold text-black">
                        Альфа-имя
                      </label>
                      <input
                        id="sms-sender-name"
                        name="smsSenderName"
                        type="text"
                        value={smsSenderName}
                        onChange={(e) => setSmsSenderName(e.target.value)}
                        placeholder="Voxi"
                        maxLength={11}
                        autoCorrect="off"
                        spellCheck={false}
                        className="w-full px-3 py-2 min-h-[40px] rounded-[10px] bg-white border border-black/[0.1] focus:border-black text-[12.5px] font-mono text-black focus:outline-none"
                      />
                    </div>

                    {smsProvider === 'rocketsms' ? (
                      <div className="space-y-1">
                        <label htmlFor="sms-api-login" className="block text-[11.5px] font-semibold text-black">
                          Логин RocketSMS
                        </label>
                        <input
                          id="sms-api-login"
                          name="smsApiLogin"
                          type="text"
                          value={smsApiLogin}
                          onChange={(e) => setSmsApiLogin(e.target.value)}
                          placeholder="Логин RocketSMS"
                          autoComplete="username"
                          autoCorrect="off"
                          autoCapitalize="none"
                          spellCheck={false}
                          className="w-full px-3 py-2 min-h-[40px] rounded-[10px] bg-white border border-black/[0.1] focus:border-black text-[12.5px] font-mono text-black focus:outline-none"
                        />
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <label htmlFor="sms-api-key" className="block text-[11.5px] font-semibold text-black">
                          {smsProvider === 'sms_by' ? 'API-токен SMS.by' : 'Bearer-токен (опц.)'}
                        </label>
                        <input
                          id="sms-api-key"
                          name="smsApiKey"
                          type="password"
                          value={smsApiKey}
                          onChange={(e) => setSmsApiKey(e.target.value)}
                          placeholder="Секретный ключ"
                          autoComplete="off"
                          autoCorrect="off"
                          autoCapitalize="none"
                          spellCheck={false}
                          className="w-full px-3 py-2 min-h-[40px] rounded-[10px] bg-white border border-black/[0.1] focus:border-black text-[12.5px] font-mono text-black focus:outline-none"
                        />
                      </div>
                    )}
                  </div>

                  {smsProvider === 'rocketsms' && (
                    <div className="space-y-1">
                      <label htmlFor="sms-rocketsms-pass" className="block text-[11.5px] font-semibold text-black">
                        Пароль / API-ключ RocketSMS
                      </label>
                      <input
                        id="sms-rocketsms-pass"
                        name="smsApiPassword"
                        type="password"
                        value={smsApiKey}
                        onChange={(e) => setSmsApiKey(e.target.value)}
                        placeholder="Пароль или API-ключ RocketSMS"
                        autoComplete="off"
                        autoCorrect="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        className="w-full px-3 py-2 min-h-[40px] rounded-[10px] bg-white border border-black/[0.1] focus:border-black text-[12.5px] font-mono text-black focus:outline-none"
                      />
                    </div>
                  )}

                  {smsProvider === 'viber_business' && (
                    <div className="space-y-1">
                      <label htmlFor="sms-viber-url" className="block text-[11.5px] font-semibold text-black">
                        Webhook URL Viber Business
                      </label>
                      <input
                        id="sms-viber-url"
                        name="smsWebhookUrl"
                        type="url"
                        value={smsWebhookUrl}
                        onChange={(e) => setSmsWebhookUrl(e.target.value)}
                        placeholder="https://gateway.company.by/viber/send"
                        autoCorrect="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        className="w-full px-3 py-2 min-h-[40px] rounded-[10px] bg-white border border-black/[0.1] focus:border-black text-[12.5px] font-mono text-black focus:outline-none"
                      />
                    </div>
                  )}

                  <div className="space-y-1">
                    <label htmlFor="sms-template" className="block text-[11.5px] font-semibold text-black">
                      Шаблон сообщения
                    </label>
                    <textarea
                      id="sms-template"
                      name="smsTemplate"
                      rows={2}
                      value={smsTemplate}
                      onChange={(e) => setSmsTemplate(e.target.value)}
                      aria-describedby="sms-template-hint"
                      className="w-full px-3 py-2 rounded-[10px] bg-white border border-black/[0.1] focus:border-black text-[12.5px] text-black focus:outline-none resize-y"
                    />
                    <p id="sms-template-hint" className="text-[11px] text-[#737373]">
                      Переменные: <code>{'{ИМЯ}'}</code>, <code>{'{КОМПАНИЯ}'}</code>,{' '}
                      <code>{'{ВРЕМЯ}'}</code>, <code>{'{АДРЕС}'}</code>, <code>{'{ТЕЛЕФОН}'}</code>.
                    </p>
                  </div>
                </fieldset>
              )}
            </div>
          </details>

          {/* CRM & Webhook Disclosure */}
          <details className="group rounded-[18px] bg-white border border-black/[0.08] overflow-hidden">
            <summary className="p-4 flex items-center justify-between gap-3 text-[13px] font-semibold text-black hover:bg-[#F5F5F5]/60 cursor-pointer list-none">
              <div className="flex items-center gap-2.5">
                <CalendarIcon className="w-4 h-4 text-[#525252] shrink-0" />
                <span>Интеграции с календарём и CRM (YCLIENTS, Google Calendar, Webhook)</span>
              </div>
              <ChevronDown className="w-4 h-4 text-[#737373] transition-transform group-open:rotate-180 shrink-0" />
            </summary>

            <div className="p-4 pt-3 border-t border-black/[0.08] space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="p-3.5 rounded-[14px] bg-[#F5F5F5] border border-black/[0.06] space-y-2.5">
                  <div className="font-display text-[13.5px] font-bold text-black">YCLIENTS</div>
                  <div className="space-y-1">
                    <label htmlFor="yclients-company-id" className="block text-[11px] font-semibold text-black">
                      ID филиала (Company ID)
                    </label>
                    <input
                      id="yclients-company-id"
                      name="yclientsCompanyId"
                      type="text"
                      inputMode="numeric"
                      autoCorrect="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      placeholder="849201"
                      value={yclientsCompanyId}
                      onChange={(e) => setYclientsCompanyId(e.target.value)}
                      className="w-full px-3 py-2 rounded-[10px] bg-white border border-black/[0.08] focus:border-black text-[12px] font-mono focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="yclients-partner-token" className="block text-[11px] font-semibold text-black">
                      Partner Token
                    </label>
                    <input
                      id="yclients-partner-token"
                      name="partnerToken"
                      type="password"
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      placeholder="Partner Token YCLIENTS"
                      value={partnerToken}
                      onChange={(e) => setPartnerToken(e.target.value)}
                      className="w-full px-3 py-2 rounded-[10px] bg-white border border-black/[0.08] focus:border-black text-[12px] font-mono focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={isTestingCalendar || !yclientsCompanyId.trim() || !partnerToken.trim()}
                    onClick={() => handleTestCalendar('yclients')}
                    className="min-h-[34px] px-3.5 rounded-full bg-black hover:bg-[#171717] text-white text-[11.5px] font-semibold transition-colors disabled:opacity-35 cursor-pointer"
                  >
                    {isTestingCalendar ? 'Проверяем...' : 'Проверить YCLIENTS'}
                  </button>
                </div>

                <div className="p-3.5 rounded-[14px] bg-[#F5F5F5] border border-black/[0.06] space-y-2.5">
                  <div className="font-display text-[13.5px] font-bold text-black">Google Calendar</div>
                  <div className="space-y-1">
                    <label htmlFor="google-calendar-id" className="block text-[11px] font-semibold text-black">
                      Calendar ID
                    </label>
                    <input
                      id="google-calendar-id"
                      name="googleCalendarId"
                      type="text"
                      autoCorrect="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      placeholder="primary или email календаря"
                      value={googleCalendarId}
                      onChange={(e) => setGoogleCalendarId(e.target.value)}
                      className="w-full px-3 py-2 rounded-[10px] bg-white border border-black/[0.08] focus:border-black text-[12px] font-mono focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="google-oauth-token" className="block text-[11px] font-semibold text-black">
                      Service Account JSON (или пусто = глобальный из .env)
                    </label>
                    <input
                      id="google-oauth-token"
                      name="googleOAuthToken"
                      type="password"
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      placeholder="Оставьте пустым при GOOGLE_SERVICE_ACCOUNT_JSON в .env"
                      value={googleOAuthToken}
                      onChange={(e) => setGoogleOAuthToken(e.target.value)}
                      className="w-full px-3 py-2 rounded-[10px] bg-white border border-black/[0.08] focus:border-black text-[12px] font-mono focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={isTestingCalendar || !googleCalendarId.trim()}
                    onClick={() => handleTestCalendar('google_calendar')}
                    className="min-h-[34px] px-3.5 rounded-full bg-black hover:bg-[#171717] text-white text-[11.5px] font-semibold transition-colors disabled:opacity-35 cursor-pointer"
                  >
                    {isTestingCalendar ? 'Проверяем...' : 'Проверить Google Calendar'}
                  </button>
                </div>

                {calendarTestResult && (
                  <div
                    role="status"
                    className={`sm:col-span-2 p-3 rounded-[12px] text-[12px] font-semibold border ${
                      calendarTestResult.ok
                        ? 'bg-[#0A0A0A] text-white border-black'
                        : 'bg-[#FFF5F3] text-[#991B1B] border-[#FE432A]/40'
                    }`}
                  >
                    {calendarTestResult.message}
                  </div>
                )}

                <div className="p-3.5 rounded-[14px] bg-[#F5F5F5] border border-black/[0.06] space-y-2 sm:col-span-2">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="webhook-url-input" className="font-display text-[13.5px] font-bold text-black">
                      Webhook (HTTP POST в CRM / 1С)
                    </label>
                    <label htmlFor="webhook-enabled-switch" className="inline-flex items-center gap-2 cursor-pointer text-[12px] font-semibold text-black">
                      <input
                        id="webhook-enabled-switch"
                        name="webhookEnabled"
                        type="checkbox"
                        {...nativeSwitchAttr}
                        checked={webhookEnabled}
                        onChange={(e) => setWebhookEnabled(e.target.checked)}
                        className="w-4 h-4 accent-black cursor-pointer"
                      />
                      <span>Включено</span>
                    </label>
                  </div>
                  <input
                    id="webhook-url-input"
                    name="webhookUrl"
                    type="url"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder="https://crm.company.by/api/voxi-webhook"
                    value={webhookUrl}
                    onChange={(e) => setWebhookUrl(e.target.value)}
                    className="w-full px-3.5 py-2 min-h-[40px] rounded-[10px] bg-white border border-black/[0.08] focus:border-black text-[12px] font-mono focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </details>

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => setIsIntegrationsOpen(false)}
              className="min-h-[38px] px-4 rounded-full bg-white hover:bg-[#EBEBEB] text-black border border-black/[0.1] text-[12px] font-semibold transition-colors cursor-pointer"
            >
              Свернуть
            </button>
            <button
              type="submit"
              disabled={isSavingSettings}
              className="min-h-[38px] px-5 rounded-full bg-black hover:bg-[#171717] text-white text-[12.5px] font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4 text-[#6BFF91]" />
              <span>{isSavingSettings ? 'Сохранение...' : 'Сохранить настройки'}</span>
            </button>
          </div>
        </form>
      )}

      {/* 3. Semantic <search> Filter & Search Bar — immediately visible above leads */}
      <search aria-label="Поиск и фильтрация звонков" className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-full bg-white border border-black/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`min-h-[34px] px-3.5 py-1 rounded-full text-[12px] font-semibold transition-colors cursor-pointer ${
                statusFilter === 'all' ? 'bg-black text-white' : 'text-[#525252] hover:text-black'
              }`}
            >
              Все ({realLogs.length})
            </button>
            {!allowIntegrationSettings && (
              <button
                type="button"
                onClick={() => setStatusFilter('unhandled')}
                className={`min-h-[34px] px-3.5 py-1 rounded-full text-[12px] font-semibold transition-colors cursor-pointer ${
                  statusFilter === 'unhandled' ? 'bg-black text-white' : 'text-[#525252] hover:text-black'
                }`}
              >
                Необработанные ({unhandledCount})
              </button>
            )}
            <button
              type="button"
              onClick={() => setStatusFilter('lead_captured')}
              className={`min-h-[34px] px-3.5 py-1 rounded-full text-[12px] font-semibold transition-colors cursor-pointer ${
                statusFilter === 'lead_captured' ? 'bg-black text-white' : 'text-[#525252] hover:text-black'
              }`}
            >
              С записью ({totalLeadsCount})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('consultation')}
              className={`min-h-[34px] px-3.5 py-1 rounded-full text-[12px] font-semibold transition-colors cursor-pointer ${
                statusFilter === 'consultation' ? 'bg-black text-white' : 'text-[#525252] hover:text-black'
              }`}
            >
              Консультации ({consultationsCount})
            </button>
            {forwardedCount > 0 && (
              <button
                type="button"
                onClick={() => setStatusFilter('forwarded')}
                className={`min-h-[34px] px-3.5 py-1 rounded-full text-[12px] font-semibold transition-colors cursor-pointer ${
                  statusFilter === 'forwarded' ? 'bg-black text-white' : 'text-[#525252] hover:text-black'
                }`}
              >
                Перевод ({forwardedCount})
              </button>
            )}
          </div>

          {testLogsCount > 0 && (
            <button
              type="button"
              aria-pressed={showTestCalls}
              onClick={() => setShowTestCalls((prev) => !prev)}
              className={`min-h-[38px] px-3.5 rounded-full text-[12px] font-semibold border transition-colors cursor-pointer ${
                showTestCalls
                  ? 'bg-[#0A0A0A] text-[#6BFF91] border-black'
                  : 'bg-white text-[#525252] hover:text-black border-black/[0.08]'
              }`}
            >
              {showTestCalls ? `Скрыть тестовые (${testLogsCount})` : `Показать тестовые (${testLogsCount})`}
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          <div className="flex items-center gap-1.5">
            <input
              type="date"
              aria-label="Дата с"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="min-h-[40px] px-3 rounded-full bg-white border border-black/[0.08] focus:border-black text-[12px] font-mono text-black focus:outline-none"
            />
            <span className="text-xs text-[#737373]">—</span>
            <input
              type="date"
              aria-label="Дата по"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="min-h-[40px] px-3 rounded-full bg-white border border-black/[0.08] focus:border-black text-[12px] font-mono text-black focus:outline-none"
            />
            {isDateFiltered && (
              <button
                type="button"
                onClick={() => {
                  setDateFrom('');
                  setDateTo('');
                }}
                className="min-h-[34px] px-2.5 rounded-full bg-[#F5F5F5] hover:bg-black hover:text-white text-[11px] font-semibold text-[#525252] transition-colors cursor-pointer"
              >
                Сбросить
              </button>
            )}
          </div>

          <div className="relative flex-1 lg:flex-none lg:w-64">
            <Search className="w-4 h-4 text-[#737373] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              name="leadsSearch"
              aria-label="Поиск по имени, номеру или услуге"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Поиск по имени, номеру, услуге..."
              className="w-full min-h-[40px] pl-9 pr-4 rounded-full bg-white border border-black/[0.08] focus:border-black text-base sm:text-[12.5px] text-black placeholder:text-[#8C8C8C] focus:outline-none transition-colors"
            />
          </div>
        </div>
      </search>

      {/* 4. Leads List */}
      <div className="space-y-3">
        {filteredLogs.length === 0 ? (
          <div className="p-10 rounded-[22px] bg-[#F5F5F5] border border-black/[0.06] text-center space-y-3">
            <div className="w-11 h-11 rounded-full bg-white border border-black/[0.08] text-black flex items-center justify-center mx-auto">
              <CalendarIcon className="w-5 h-5" />
            </div>
            <div className="font-display text-[15px] font-bold text-black">
              {searchQuery ? 'Ничего не найдено' : 'Заявок пока нет'}
            </div>
            <p className="text-[12.5px] text-[#737373] max-w-sm mx-auto">
              {searchQuery
                ? 'Попробуйте изменить запрос или переключить фильтр статуса.'
                : 'Здесь появляются контакты клиентов и записи разговоров после звонков вашему боту.'}
            </p>
            {!searchQuery && onOpenVoiceTest && (
              <button
                type="button"
                onClick={onOpenVoiceTest}
                className="min-h-[40px] px-5 rounded-full bg-black hover:bg-[#171717] text-white text-[12px] font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Radio className="w-4 h-4 text-[#6BFF91]" />
                <span>Сделать пробный звонок</span>
              </button>
            )}
          </div>
        ) : (
          filteredLogs.map((log) => {
            const isLead = log.status === 'lead_captured';
            const isForwarded = log.status === 'forwarded';
            const isVoicemail = (log.status as string) === 'voicemail_detected';
            const isSpam = log.status === 'spam';
            const statusBadgeLabel = isLead
              ? 'Записан'
              : isForwarded
              ? 'Перевод'
              : isVoicemail
              ? 'Автоответчик'
              : isSpam
              ? 'Спам'
              : 'Консультация';
            const statusBadgeClass = isLead
              ? 'bg-[#6BFF91] text-black'
              : isForwarded
              ? 'bg-[#EEF0FF] text-[#2F44FF] border border-[#2F44FF]/20'
              : isVoicemail || isSpam
              ? 'bg-[#FEF3DC] text-[#B26A00] border border-[#B26A00]/20'
              : 'bg-[#F5F5F5] text-[#525252] border border-black/[0.08]';
            const isExpanded = expandedCallId === log.id;

            return (
              <article
                key={log.id}
                className="p-5 rounded-[22px] bg-white border border-black/[0.08] hover:border-black/20 space-y-3.5 transition-colors"
              >
                {/* Header row of card */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-[12px] flex items-center justify-center shrink-0 ${
                        isLead
                          ? 'bg-[#0A0A0A] text-[#6BFF91]'
                          : 'bg-[#F5F5F5] text-black border border-black/[0.06]'
                      }`}
                    >
                      <Phone className="w-4 h-4" />
                    </div>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display text-[15px] font-bold text-black">
                          {log.callerName || log.capturedData?.clientName || 'Клиент'}
                        </span>
                        <span
                          className={`font-mono text-[10px] uppercase tracking-[0.06em] font-bold px-2.5 py-0.5 rounded-full ${statusBadgeClass}`}
                        >
                          {statusBadgeLabel}
                        </span>
                        {(log.isTest || log.id.startsWith('call-live-') || log.id.startsWith('test-')) && (
                          <span className="font-mono text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#F5F5F5] text-[#737373] border border-black/[0.08]">
                            Тест
                          </span>
                        )}
                        {!allowIntegrationSettings && (
                          <button
                            type="button"
                            onClick={() => void handleCycleHandledStatus(log)}
                            title="Нажмите, чтобы переключить статус обработки заявки"
                            className={`font-mono text-[10px] font-bold px-2.5 py-0.5 rounded-full border cursor-pointer transition-colors ${
                              getHandledStatus(log) === 'done'
                                ? 'bg-[#E7F8EE] text-[#15803D] border-[#15803D]/25'
                                : getHandledStatus(log) === 'in_progress'
                                ? 'bg-[#FEF3DC] text-[#B26A00] border-[#B26A00]/25'
                                : 'bg-white text-[#525252] border-black/[0.12] hover:border-black'
                            }`}
                          >
                            {getHandledStatus(log) === 'done'
                              ? '✓ Обработан'
                              : getHandledStatus(log) === 'in_progress'
                              ? '• В работе'
                              : 'Новый'}
                          </button>
                        )}
                        {log.capturedData?.assignedAgentName && (
                          <span className="font-mono text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[#0A0A0A] text-[#6BFF91]">
                            Ответственный: {log.capturedData.assignedAgentName}
                          </span>
                        )}
                        <span className="font-mono text-[11px] text-[#737373]">
                          {log.timestamp}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 text-[12.5px] font-mono text-[#525252] mt-0.5">
                        <span>{log.callerNumber}</span>
                        <button
                          type="button"
                          onClick={(e) => handleCopyPhone(log.id, log.callerNumber, e)}
                          aria-label={`Скопировать номер ${log.callerNumber}`}
                          className="voxi-hit-target p-1 rounded-md text-[#737373] hover:text-black hover:bg-[#F5F5F5] cursor-pointer transition-colors"
                          title="Скопировать номер"
                        >
                          {copiedPhoneId === log.id ? (
                            <span className="text-[11px] text-[#15803D] font-sans font-semibold">
                              Скопировано
                            </span>
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
                    {log.callerNumber &&
                      !log.isTest &&
                      !log.callerNumber.includes('(Тест)') &&
                      log.callerNumber.replace(/[^\d+]/g, '').length >= 7 && (
                        <a
                          href={`tel:${log.callerNumber.replace(/[^\d+]/g, '')}`}
                          className="min-h-[38px] px-4 rounded-full bg-black hover:bg-[#171717] text-white text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors"
                        >
                          <Phone className="w-3.5 h-3.5 text-[#6BFF91]" />
                          <span>Позвонить</span>
                        </a>
                      )}

                    {log.transcript && log.transcript.length > 0 && (
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        onClick={() => setExpandedCallId(isExpanded ? null : log.id)}
                        title="Текстовая стенограмма диалога (аудио по Закону 99-З не хранится)"
                        className={`min-h-[38px] px-4 rounded-full text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer border ${
                          isExpanded
                            ? 'bg-black text-[#6BFF91] border-black'
                            : 'bg-[#F5F5F5] hover:bg-black hover:text-white text-black border border-black/[0.08]'
                        }`}
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>{isExpanded ? 'Скрыть диалог' : 'Диалог'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Details row: Service/Object/Inquiry, Time, Price */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-[14px] bg-[#F5F5F5] border border-black/[0.06] text-[12.5px]">
                  <div>
                    <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#737373] block mb-0.5">
                      {log.capturedData?.topicKind === 'object' || agent.modulesConfig?.objects?.enabled
                        ? 'Объект'
                        : log.capturedData?.topicKind === 'inquiry'
                        ? 'Заявка'
                        : 'Услуга'}
                    </span>
                    <span className="font-semibold text-black">
                      {log.capturedData?.objectOrTopic || log.capturedData?.service || 'Консультация по обращению'}
                    </span>
                  </div>

                  <div>
                    <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#737373] block mb-0.5">
                      Время записи
                    </span>
                    <span className="font-semibold text-black flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#525252] shrink-0" />
                      <span>
                        {log.bookedSlot
                          ? log.bookedSlot.time && !(log.bookedSlot.date || '').includes(log.bookedSlot.time)
                            ? `${log.bookedSlot.date || 'Ближайшая дата'}, ${log.bookedSlot.time}`
                            : log.bookedSlot.date || log.bookedSlot.time || 'Ближайшая дата'
                          : log.capturedData?.preferredDate || 'Уточняется'}
                      </span>
                    </span>
                  </div>

                  <div>
                    <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#737373] block mb-0.5">
                      Сумма заказа
                    </span>
                    <span className="font-mono font-bold text-black">
                      {log.dealValueByn > 0 ? `${log.dealValueByn} BYN` : 'По прайсу'}
                    </span>
                  </div>
                </div>

                {/* Qualification details (if captured) */}
                {log.capturedData?.qualificationAnswers && (
                  <p className="text-[12.5px] text-[#404040] leading-relaxed">
                    <strong className="text-black font-semibold">Детали квалификации:</strong>{' '}
                    {log.capturedData.qualificationAnswers}
                  </p>
                )}

                {/* AI Summary */}
                {log.summary && (
                  <p className="text-[12.5px] text-[#525252] leading-relaxed">
                    <strong className="text-black font-semibold">Резюме:</strong> {log.summary}
                  </p>
                )}

                {/* Transcript Disclosure */}
                {log.transcript && log.transcript.length > 0 && (
                  <div>
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() => setExpandedCallId(isExpanded ? null : log.id)}
                      className="min-h-[32px] text-[12px] font-semibold text-black/75 hover:text-black inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>{isExpanded ? 'Скрыть расшифровку' : 'Показать расшифровку диалога'}</span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                      />
                    </button>

                    {isExpanded && (
                      <div className="mt-2.5 p-4 rounded-[14px] bg-[#F5F5F5] border border-black/[0.06] space-y-2.5 text-[12.5px]">
                        {log.transcript.map((t, idx) => {
                          const isBot = t.speaker === 'assistant';
                          return (
                            <div
                              key={idx}
                              className={`flex flex-col ${isBot ? 'items-start' : 'items-end'}`}
                            >
                              <div className="font-mono text-[10px] text-[#737373] mb-1">
                                {isBot ? 'Бот Voxi' : 'Клиент'} · {t.time}
                              </div>
                              <div
                                className={`px-3.5 py-2 rounded-[14px] max-w-[85%] leading-relaxed ${
                                  isBot
                                    ? 'bg-white text-black border border-black/[0.06] rounded-tl-xs'
                                    : 'bg-[#0A0A0A] text-white rounded-tr-xs'
                                }`}
                              >
                                {t.text}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })
        )}

        {!allowIntegrationSettings && serverHasMore && (
          <div className="pt-2 flex justify-center">
            <button
              type="button"
              disabled={isLoadingMore}
              onClick={() => void handleLoadMoreCalls()}
              className="min-h-[42px] px-6 rounded-full bg-white hover:bg-black hover:text-white border border-black/[0.14] text-black text-[12.5px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              {isLoadingMore
                ? 'Загрузка звонков…'
                : `Загрузить ещё (показано ${mergedLogs.length}${serverTotal ? ` из ${serverTotal}` : ''})`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
