import React, { useEffect, useState } from 'react';
import {
  SendSquareIcon as Send,
  ChatRoundDotsIcon as MessageSquare,
  CalendarIcon as Calendar,
  SettingsIcon as Webhook,
  CheckCircleIcon as CheckCircle2,
  DisketteIcon as Save,
  ShieldCheckIcon as ShieldCheck,
} from '@solar-icons/react/bold-duotone';

const Spinner: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <span
    aria-hidden="true"
    className={`inline-block rounded-full border-2 border-current border-t-transparent animate-spin ${className}`}
  />
);
import {
  AgentConfig,
  CallerNotificationConfig,
  TelegramSettings,
  WebhookSettings,
  YclientsSlotConfig,
} from '../../types';
import { sendTestTelegramCard } from '../../lib/voiceEngineService';
import { YclientsService } from '../../lib/yclientsService';

interface ClientIntegrationsFormProps {
  agent: AgentConfig;
  telegramSettings: TelegramSettings;
  webhookSettings: WebhookSettings;
  onSave: (
    telegram: TelegramSettings,
    webhook: WebhookSettings,
    updatedAgent: AgentConfig
  ) => Promise<void> | void;
}

const DEFAULT_SMS_TEMPLATE =
  'Спасибо за звонок в {{company}}! Мы зафиксировали ваш запрос. Наш адрес: {{address}}. Если появятся вопросы — перезвоните нам.';

export const ClientIntegrationsForm: React.FC<ClientIntegrationsFormProps> = ({
  agent,
  telegramSettings,
  webhookSettings,
  onSave,
}) => {
  const [tg, setTg] = useState<TelegramSettings>(telegramSettings);
  const [wh, setWh] = useState<WebhookSettings>({
    webhookUrl: webhookSettings.webhookUrl || '',
    secretKey: webhookSettings.secretKey || '',
    isEnabled: Boolean(webhookSettings.isEnabled),
    sendFormat: webhookSettings.sendFormat || 'json_standard',
  });
  const [sms, setSms] = useState<CallerNotificationConfig>(() => {
    const existing = agent.callerNotification;
    const provider =
      existing?.provider === 'rocketsms' ? 'rocketsms' : 'sms_by';
    return {
      isEnabled: Boolean(existing?.isEnabled),
      channel: 'sms',
      provider,
      template: existing?.template || DEFAULT_SMS_TEMPLATE,
      sendMapLink: Boolean(existing?.sendMapLink),
      notifyOnlyOnLead: existing?.notifyOnlyOnLead !== false,
      senderName: existing?.senderName || '',
      apiKey: existing?.apiKey || '',
      apiLogin: existing?.apiLogin || '',
      testPhone: existing?.testPhone || '',
    };
  });
  const [cal, setCal] = useState<YclientsSlotConfig>(() => {
    const existing = agent.yclientsConfig;
    return {
      isEnabled: Boolean(existing?.isEnabled),
      platform: existing?.platform || 'none',
      companyId: existing?.companyId || existing?.yclientsCompanyId || existing?.googleCalendarId || '',
      partnerToken: existing?.partnerToken || existing?.yclientsPartnerToken || existing?.googleOAuthToken || '',
      autoBookSlots: existing?.autoBookSlots !== false,
      notifyClientSms: Boolean(existing?.notifyClientSms),
      selectedStaff: existing?.selectedStaff || 'all',
    };
  });

  const [isSaving, setIsSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const [tgTesting, setTgTesting] = useState(false);
  const [tgFeedback, setTgFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const [smsTesting, setSmsTesting] = useState(false);
  const [smsFeedback, setSmsFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const [calTesting, setCalTesting] = useState(false);
  const [calFeedback, setCalFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const [whTesting, setWhTesting] = useState(false);
  const [whFeedback, setWhFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  // Синхронизация при переключении клиента
  useEffect(() => {
    setTg(telegramSettings);
    setWh({
      webhookUrl: webhookSettings.webhookUrl || '',
      secretKey: webhookSettings.secretKey || '',
      isEnabled: Boolean(webhookSettings.isEnabled),
      sendFormat: webhookSettings.sendFormat || 'json_standard',
    });
    const existingSms = agent.callerNotification;
    setSms({
      isEnabled: Boolean(existingSms?.isEnabled),
      channel: 'sms',
      provider: existingSms?.provider === 'rocketsms' ? 'rocketsms' : 'sms_by',
      template: existingSms?.template || DEFAULT_SMS_TEMPLATE,
      sendMapLink: Boolean(existingSms?.sendMapLink),
      notifyOnlyOnLead: existingSms?.notifyOnlyOnLead !== false,
      senderName: existingSms?.senderName || '',
      apiKey: existingSms?.apiKey || '',
      apiLogin: existingSms?.apiLogin || '',
      testPhone: existingSms?.testPhone || '',
    });
    const existingCal = agent.yclientsConfig;
    setCal({
      isEnabled: Boolean(existingCal?.isEnabled),
      platform: existingCal?.platform || 'none',
      companyId: existingCal?.companyId || existingCal?.yclientsCompanyId || existingCal?.googleCalendarId || '',
      partnerToken: existingCal?.partnerToken || existingCal?.yclientsPartnerToken || existingCal?.googleOAuthToken || '',
      autoBookSlots: existingCal?.autoBookSlots !== false,
      notifyClientSms: Boolean(existingCal?.notifyClientSms),
      selectedStaff: existingCal?.selectedStaff || 'all',
    });
    setSaveFeedback(null);
    setTgFeedback(null);
    setSmsFeedback(null);
    setCalFeedback(null);
    setWhFeedback(null);
  }, [agent.id, telegramSettings, webhookSettings]);

  const handleSaveAll = async () => {
    setIsSaving(true);
    setSaveFeedback(null);
    try {
      const updatedAgent: AgentConfig = {
        ...agent,
        callerNotification: {
          ...sms,
          channel: 'sms',
          provider: sms.provider === 'rocketsms' ? 'rocketsms' : 'sms_by',
        },
        yclientsConfig: {
          ...cal,
          isEnabled: cal.platform !== 'none' && cal.isEnabled,
        },
      };
      await onSave(tg, wh, updatedAgent);
      setSaveFeedback({ ok: true, msg: 'Интеграции клиента сохранены в БД' });
    } catch (err: any) {
      setSaveFeedback({
        ok: false,
        msg: err?.message || 'Ошибка сохранения интеграций',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleTestTelegram = async () => {
    if (!tg.chatId.trim()) {
      setTgFeedback({ ok: false, msg: 'Укажите Telegram Chat ID' });
      return;
    }
    setTgTesting(true);
    setTgFeedback(null);
    const res = await sendTestTelegramCard({
      botToken: tg.botToken.trim() || undefined,
      chatId: tg.chatId.trim(),
      companyName: agent.companyName,
    });
    setTgTesting(false);
    setTgFeedback({ ok: res.ok, msg: res.message });
  };

  const handleTestSms = async () => {
    const recipient = (sms.testPhone || '').trim();
    if (!recipient) {
      setSmsFeedback({ ok: false, msg: 'Укажите тестовый номер телефона (+375...)' });
      return;
    }
    if (!(sms.apiKey || '').trim()) {
      setSmsFeedback({ ok: false, msg: 'Укажите API-ключ/пароль шлюза клиента' });
      return;
    }
    if (sms.provider === 'rocketsms' && !(sms.apiLogin || '').trim()) {
      setSmsFeedback({ ok: false, msg: 'Для RocketSMS укажите логин (username) клиента' });
      return;
    }
    setSmsTesting(true);
    setSmsFeedback(null);
    try {
      const rendered = (sms.template || DEFAULT_SMS_TEMPLATE)
        .replace(/\{\{company\}\}/gi, agent.companyName || 'Voxi.by')
        .replace(/\{\{address\}\}/gi, agent.address || agent.city || 'Минск');
      const res = await fetch('/api/dispatch-webhook', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          action: 'caller_notification',
          provider: sms.provider === 'rocketsms' ? 'rocketsms' : 'sms_by',
          apiKey: sms.apiKey?.trim() || '',
          apiLogin: sms.apiLogin?.trim() || '',
          senderName: sms.senderName?.trim() || '',
          recipient,
          message: `[ТЕСТ] ${rendered}`,
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok) {
        setSmsFeedback({
          ok: true,
          msg: data.message || `Тестовое SMS отправлено на ${recipient}`,
        });
      } else {
        setSmsFeedback({
          ok: false,
          msg: data?.error || `Ошибка отправки SMS (HTTP ${res.status})`,
        });
      }
    } catch (err: any) {
      setSmsFeedback({
        ok: false,
        msg: err?.message || 'Сетевая ошибка при отправке тестового SMS',
      });
    } finally {
      setSmsTesting(false);
    }
  };

  const handleTestCalendar = async () => {
    if (cal.platform === 'none') {
      setCalFeedback({ ok: false, msg: 'Выберите платформу (YCLIENTS или Google Calendar)' });
      return;
    }
    if (!cal.companyId.trim()) {
      setCalFeedback({ ok: false, msg: 'Укажите ID филиала / календаря' });
      return;
    }
    setCalTesting(true);
    setCalFeedback(null);
    const res = await YclientsService.testConnection(
      cal.platform,
      cal.companyId.trim(),
      cal.partnerToken.trim()
    );
    setCalTesting(false);
    setCalFeedback({ ok: res.ok, msg: res.message });
  };

  const handleTestWebhook = async () => {
    if (!wh.webhookUrl.trim()) {
      setWhFeedback({ ok: false, msg: 'Укажите URL CRM-вебхука' });
      return;
    }
    setWhTesting(true);
    setWhFeedback(null);
    try {
      const res = await fetch('/api/dispatch-webhook', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          webhookUrl: wh.webhookUrl.trim(),
          secretKey: wh.secretKey.trim(),
          sendFormat: wh.sendFormat,
          isTest: true,
          payload: {
            companyName: agent.companyName || 'Voxi.by',
            clientName: 'Тестовый клиент Voxi.by',
            callerNumber: '+375291234567',
            summary: 'Тестовая проверка CRM-интеграции из админ-панели Voxi.by',
            service: 'Консультация',
            estimatedPriceByn: 120,
          },
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok) {
        setWhFeedback({
          ok: true,
          msg: data.message || `Вебхук ответил HTTP ${data.httpStatus || 200} (${wh.sendFormat})`,
        });
      } else {
        setWhFeedback({
          ok: false,
          msg: data?.error || `Ошибка доставки CRM-вебхука (HTTP ${res.status})`,
        });
      }
    } catch (err: any) {
      setWhFeedback({
        ok: false,
        msg: err?.message || 'Сетевая ошибка при проверке CRM-вебхука',
      });
    } finally {
      setWhTesting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Верхняя панель сохранения */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
        <div>
          <h3 className="text-base font-extrabold text-slate-900">
            Интеграции клиента: {agent.companyName}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Telegram-карточки, SMS-визитка по ключам клиента, онлайн-запись и CRM-вебхуки (Bitrix24 / amoCRM / JSON).
          </p>
        </div>
        <div className="flex items-center gap-3">
          {saveFeedback && (
            <span
              className={`text-xs font-semibold px-3 py-1.5 rounded-lg border ${
                saveFeedback.ok
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-rose-50 text-rose-700 border-rose-200'
              }`}
            >
              {saveFeedback.msg}
            </span>
          )}
          <button
            type="button"
            onClick={handleSaveAll}
            disabled={isSaving}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer"
          >
            {isSaving ? <Spinner className="w-4 h-4" /> : <Save className="w-4 h-4" />}
            Сохранить интеграции
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* 1. Telegram */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-200 text-sky-600 flex items-center justify-center">
                <Send className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-sm font-extrabold text-slate-900">Telegram-карточки заявок</h4>
                <p className="text-[11px] text-slate-500">Мгновенная отправка итогов звонка менеджеру</p>
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={tg.isEnabled}
                onChange={(e) => setTg({ ...tg, isEnabled: e.target.checked })}
                className="w-4 h-4 accent-sky-600 rounded"
              />
              Включено
            </label>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                Telegram Chat ID / Группа
              </label>
              <input
                type="text"
                value={tg.chatId}
                onChange={(e) => setTg({ ...tg, chatId: e.target.value })}
                placeholder="-1001234567890 или 123456789"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                Свой Bot Token (опционально)
              </label>
              <input
                type="password"
                value={tg.botToken}
                onChange={(e) => setTg({ ...tg, botToken: e.target.value })}
                placeholder="Оставьте пустым — используется бот платформы Voxi.by"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
              />
            </div>

            <div className="flex flex-wrap gap-4 pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={tg.notifyOnLead}
                  onChange={(e) => setTg({ ...tg, notifyOnLead: e.target.checked })}
                  className="w-4 h-4 accent-sky-600 rounded"
                />
                При целевой заявке
              </label>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={tg.notifyOnMissed}
                  onChange={(e) => setTg({ ...tg, notifyOnMissed: e.target.checked })}
                  className="w-4 h-4 accent-sky-600 rounded"
                />
                При переводе / пропущенном
              </label>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleTestTelegram}
              disabled={tgTesting}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sky-50 border border-sky-200 text-sky-700 text-xs font-bold hover:bg-sky-100 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {tgTesting ? <Spinner /> : <Send className="w-3.5 h-3.5" />}
              Отправить тест в Telegram
            </button>
            {tgFeedback && (
              <span
                className={`text-xs font-semibold flex items-center gap-1 ${
                  tgFeedback.ok ? 'text-emerald-700' : 'text-rose-600'
                }`}
              >
                {tgFeedback.ok ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> : <span className="font-bold">!</span>}
                {tgFeedback.msg}
              </span>
            )}
          </div>
        </div>

        {/* 2. CRM Webhook (Bitrix24 / amoCRM / JSON) */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-600 flex items-center justify-center">
                <Webhook className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-sm font-extrabold text-slate-900">CRM-вебхук (Bitrix24 / amoCRM / JSON)</h4>
                <p className="text-[11px] text-slate-500">Автосоздание лида в CRM сразу после звонка</p>
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={wh.isEnabled}
                onChange={(e) => setWh({ ...wh, isEnabled: e.target.checked })}
                className="w-4 h-4 accent-indigo-600 rounded"
              />
              Включено
            </label>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                Формат отправки
              </label>
              <div className="grid grid-cols-3 gap-2">
                {([
                  { id: 'json_standard', label: 'JSON Standard' },
                  { id: 'bitrix24', label: 'Bitrix24 REST' },
                  { id: 'amocrm', label: 'amoCRM' },
                ] as const).map((fmt) => (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => setWh({ ...wh, sendFormat: fmt.id })}
                    className={`px-2.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                      wh.sendFormat === fmt.id
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {fmt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                Webhook URL
              </label>
              <input
                type="url"
                value={wh.webhookUrl}
                onChange={(e) => setWh({ ...wh, webhookUrl: e.target.value })}
                placeholder={
                  wh.sendFormat === 'bitrix24'
                    ? 'https://company.bitrix24.by/rest/1/xxxxx/crm.lead.add.json'
                    : wh.sendFormat === 'amocrm'
                      ? 'https://company.amocrm.ru/api/v4/leads/complex'
                      : 'https://crm.example.by/api/voxi-webhook'
                }
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                Секретный ключ (заголовок X-Voxi-Secret)
              </label>
              <input
                type="password"
                value={wh.secretKey}
                onChange={(e) => setWh({ ...wh, secretKey: e.target.value })}
                placeholder="Опционально: для подписи и верификации входящих запросов"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleTestWebhook}
              disabled={whTesting}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-bold hover:bg-indigo-100 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {whTesting ? <Spinner /> : <Webhook className="w-3.5 h-3.5" />}
              Проверить CRM-вебхук
            </button>
            {whFeedback && (
              <span
                className={`text-xs font-semibold flex items-center gap-1 ${
                  whFeedback.ok ? 'text-emerald-700' : 'text-rose-600'
                }`}
              >
                {whFeedback.ok ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> : <span className="font-bold">!</span>}
                {whFeedback.msg}
              </span>
            )}
          </div>
        </div>

        {/* 3. SMS-визитка звонящему (строго по ключам клиента) */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center">
                <MessageSquare className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-sm font-extrabold text-slate-900">SMS-визитка клиенту (ключи клиента)</h4>
                <p className="text-[11px] text-slate-500 flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3 text-emerald-600" />
                  Изолированный шлюз клиента: баланс платформы не тратится
                </p>
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={sms.isEnabled}
                onChange={(e) => setSms({ ...sms, isEnabled: e.target.checked })}
                className="w-4 h-4 accent-emerald-600 rounded"
              />
              Включено
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                SMS-провайдер РБ
              </label>
              <select
                value={sms.provider === 'rocketsms' ? 'rocketsms' : 'sms_by'}
                onChange={(e) =>
                  setSms({ ...sms, provider: e.target.value as 'sms_by' | 'rocketsms' })
                }
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              >
                <option value="sms_by">SMS.by (API Token)</option>
                <option value="rocketsms">RocketSMS.by (Login + Pass)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                Альфа-имя (Sender)
              </label>
              <input
                type="text"
                value={sms.senderName || ''}
                onChange={(e) => setSms({ ...sms, senderName: e.target.value })}
                placeholder="Напр., AutoMaster"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              />
            </div>
          </div>

          <div className={`grid gap-3 ${sms.provider === 'rocketsms' ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {sms.provider === 'rocketsms' && (
              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                  Логин RocketSMS
                </label>
                <input
                  type="text"
                  value={sms.apiLogin || ''}
                  onChange={(e) => setSms({ ...sms, apiLogin: e.target.value })}
                  placeholder="username"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                />
              </div>
            )}
            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                {sms.provider === 'rocketsms' ? 'Пароль / API-ключ RocketSMS' : 'API-токен SMS.by'}
              </label>
              <input
                type="password"
                value={sms.apiKey || ''}
                onChange={(e) => setSms({ ...sms, apiKey: e.target.value })}
                placeholder="Ключ из личного кабинета клиента"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
              Шаблон SMS-визитки
            </label>
            <textarea
              rows={2}
              value={sms.template}
              onChange={(e) => setSms({ ...sms, template: e.target.value })}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
            />
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 mt-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={sms.notifyOnlyOnLead}
                onChange={(e) => setSms({ ...sms, notifyOnlyOnLead: e.target.checked })}
                className="w-3.5 h-3.5 accent-emerald-600 rounded"
              />
              Отправлять только при целевом обращении (не на спам/сброс)
            </label>
          </div>

          <div className="pt-2 border-t border-slate-100 space-y-2">
            <div className="flex items-center gap-2">
              <input
                type="tel"
                value={sms.testPhone || ''}
                onChange={(e) => setSms({ ...sms, testPhone: e.target.value })}
                placeholder="+375 29 XXX-XX-XX"
                className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              />
              <button
                type="button"
                onClick={handleTestSms}
                disabled={smsTesting}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold hover:bg-emerald-100 disabled:opacity-50 transition-colors cursor-pointer shrink-0"
              >
                {smsTesting ? <Spinner /> : <MessageSquare className="w-3.5 h-3.5" />}
                Тест SMS
              </button>
            </div>
            {smsFeedback && (
              <div
                className={`text-xs font-semibold flex items-center gap-1 ${
                  smsFeedback.ok ? 'text-emerald-700' : 'text-rose-600'
                }`}
              >
                {smsFeedback.ok ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> : <span className="font-bold">!</span>}
                {smsFeedback.msg}
              </div>
            )}
          </div>
        </div>

        {/* 4. YCLIENTS / Google Calendar */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center">
                <Calendar className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-sm font-extrabold text-slate-900">Онлайн-запись (YCLIENTS / Google Calendar)</h4>
                <p className="text-[11px] text-slate-500">Проверка свободных слотов и автобронирование</p>
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={cal.isEnabled && cal.platform !== 'none'}
                onChange={(e) =>
                  setCal({
                    ...cal,
                    isEnabled: e.target.checked,
                    platform: e.target.checked && cal.platform === 'none' ? 'yclients' : cal.platform,
                  })
                }
                className="w-4 h-4 accent-amber-600 rounded"
              />
              Включено
            </label>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                Платформа расписания
              </label>
              <select
                value={cal.platform}
                onChange={(e) => {
                  const next = e.target.value as 'none' | 'yclients' | 'google_calendar';
                  setCal({ ...cal, platform: next, isEnabled: next !== 'none' });
                }}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
              >
                <option value="none">Не используется (только сбор заявок)</option>
                <option value="yclients">YCLIENTS (онлайн-запись)</option>
                <option value="google_calendar">Google Calendar</option>
              </select>
            </div>

            {cal.platform !== 'none' && (
              <>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                    {cal.platform === 'yclients' ? 'Company ID (ID филиала YCLIENTS)' : 'Google Calendar ID'}
                  </label>
                  <input
                    type="text"
                    value={cal.companyId}
                    onChange={(e) => setCal({ ...cal, companyId: e.target.value })}
                    placeholder={cal.platform === 'yclients' ? 'Напр., 842910' : 'calendar@group.calendar.google.com'}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                    {cal.platform === 'yclients' ? 'Partner Token + User Token' : 'OAuth / Service Account токен (если требуется)'}
                  </label>
                  <input
                    type="password"
                    value={cal.partnerToken}
                    onChange={(e) => setCal({ ...cal, partnerToken: e.target.value })}
                    placeholder="Токен доступа к API расписания"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                  />
                </div>

                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cal.autoBookSlots}
                    onChange={(e) => setCal({ ...cal, autoBookSlots: e.target.checked })}
                    className="w-4 h-4 accent-amber-600 rounded"
                  />
                  Разрешить ассистенту автоматически бронировать слот
                </label>
              </>
            )}
          </div>

          {cal.platform !== 'none' && (
            <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleTestCalendar}
                disabled={calTesting}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold hover:bg-amber-100 disabled:opacity-50 transition-colors cursor-pointer"
              >
                {calTesting ? <Spinner /> : <Calendar className="w-3.5 h-3.5" />}
                Проверить подключение
              </button>
              {calFeedback && (
                <span
                  className={`text-xs font-semibold flex items-center gap-1 ${
                    calFeedback.ok ? 'text-emerald-700' : 'text-rose-600'
                  }`}
                >
                  {calFeedback.ok ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> : <span className="font-bold">!</span>}
                  {calFeedback.msg}
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
