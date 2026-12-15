/**
 * Caller Notification Service (SMS, Viber, Telegram Auto-Followup to the Caller)
 * Sends instant confirmation cards to the customer's phone (+375...) right after call completion:
 * - Booking confirmation
 * - Exact company address & map navigation link
 * - Direct contact phone for inquiries
 */

import { CallerNotificationConfig, CapturedLeadData } from '../types';

export interface CallerNotificationPayload {
  toPhone: string;
  clientName?: string;
  companyName: string;
  service?: string;
  date?: string;
  time?: string;
  address?: string;
  contactPhone?: string;
  config: CallerNotificationConfig;
}

export interface CallerNotificationResult {
  ok: boolean;
  channel: 'sms' | 'viber' | 'telegram';
  formattedMessage: string;
  deliveryStatus: 'sent' | 'simulated' | 'failed';
  errorMessage?: string;
}

/**
 * Format message template with actual lead variables
 */
export function formatCallerTemplate(template: string, vars: {
  clientName?: string;
  companyName: string;
  service?: string;
  date?: string;
  time?: string;
  address?: string;
  contactPhone?: string;
}): string {
  let result = template || 'Здравствуйте, {ИМЯ}! Вы записаны в {КОМПАНИЯ} ({УСЛУГА}). Время: {ВРЕМЯ}. Адрес: {АДРЕС}. Тел: {ТЕЛЕФОН}';

  result = result
    .replace(/\{ИМЯ\}/g, vars.clientName || 'клиент')
    .replace(/\{КОМПАНИЯ\}/g, vars.companyName || 'Компания')
    .replace(/\{УСЛУГА\}/g, vars.service || 'консультацию')
    .replace(/\{ДАТА\}/g, vars.date || 'согласованную дату')
    .replace(/\{ВРЕМЯ\}/g, vars.time || 'согласованное время')
    .replace(/\{АДРЕС\}/g, vars.address || '')
    .replace(/\{ТЕЛЕФОН\}/g, vars.contactPhone || '');

  return result;
}

/**
 * Dispatches notification to the caller
 */
export async function sendCallerFollowUpNotification(payload: CallerNotificationPayload): Promise<CallerNotificationResult> {
  const { toPhone, clientName, companyName, service, date, time, address, contactPhone, config } = payload;

  if (!config.isEnabled) {
    return {
      ok: false,
      channel: config.channel,
      formattedMessage: '',
      deliveryStatus: 'failed',
      errorMessage: 'Caller notification is disabled in settings',
    };
  }

  const messageText = formatCallerTemplate(config.template, {
    clientName,
    companyName,
    service,
    date,
    time,
    address,
    contactPhone,
  });

  try {
    const adminToken = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('voxi_admin_token') || '' : '';
    const res = await fetch('/api/dispatch-webhook', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        ...(adminToken ? { 'X-Admin-Token': adminToken } : {}),
      },
      body: JSON.stringify({
        channel: config.channel,
        recipient: toPhone,
        message: messageText,
        senderName: config.senderName || companyName,
        provider: config.provider,
        apiKey: config.apiKey || '',
        apiLogin: config.apiLogin || '',
        webhookUrl: config.webhookUrl || '',
        action: 'caller_notification',
        ...(adminToken ? { adminToken } : {}),
      }),
    });

    const data = await res.json().catch(() => null);
    if (res.ok && data?.ok) {
      return {
        ok: true,
        channel: config.channel,
        formattedMessage: messageText,
        deliveryStatus: 'sent',
      };
    }

    return {
      ok: false,
      channel: config.channel,
      formattedMessage: messageText,
      deliveryStatus: 'failed',
      errorMessage: data?.error || `Ошибка отправки (HTTP ${res.status})`,
    };
  } catch (err: any) {
    return {
      ok: false,
      channel: config.channel,
      formattedMessage: messageText,
      deliveryStatus: 'failed',
      errorMessage: err?.message || 'Сетевая ошибка при обращении к /api/dispatch-webhook',
    };
  }
}

/**
 * Helper to build payload directly from captured lead
 */
export function buildNotificationFromLead(
  callerPhone: string,
  lead: CapturedLeadData,
  companyName: string,
  address: string,
  contactPhone: string,
  config: CallerNotificationConfig
): CallerNotificationPayload {
  return {
    toPhone: callerPhone,
    clientName: lead.clientName,
    companyName,
    service: lead.service,
    date: lead.preferredDate,
    time: lead.preferredTime,
    address: lead.cityOrBranch || address,
    contactPhone,
    config,
  };
}
