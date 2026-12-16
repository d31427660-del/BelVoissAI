import {
  AgentConfig,
  AgentQuickNotes,
  CallLog,
  PlatformSystemHealth,
  SipSettings,
  TelegramSettings,
  UserSession,
  WebhookSettings,
} from '../types';

// Сессия живёт ТОЛЬКО в HttpOnly-cookie (недоступна JS). В localStorage хранится лишь непсекретный флаг-подсказка,
// чтобы не делать лишний запрос /me для анонимных посетителей лендинга.
const SESSION_HINT_KEY = 'voxi_has_session';

export interface IspWorkspaceBundle {
  user: UserSession;
  agent: AgentConfig | null;
  sipSettings: SipSettings | null;
  telegramSettings: TelegramSettings | null;
  webhookSettings: WebhookSettings | null;
  callLogs: CallLog[];
}

export interface IspDbStatus {
  available: boolean;
  configured: boolean;
  connected: boolean;
  error?: string;
}

let cachedStatusPromise: Promise<IspDbStatus> | null = null;

export function hasSessionHint(): boolean {
  try {
    return localStorage.getItem(SESSION_HINT_KEY) === '1';
  } catch {
    return false;
  }
}

function setSessionHint(active: boolean): void {
  try {
    if (active) localStorage.setItem(SESSION_HINT_KEY, '1');
    else localStorage.removeItem(SESSION_HINT_KEY);
  } catch {
    // ignore storage errors
  }
}

async function callIspDb(
  action: string,
  options: { method?: 'GET' | 'POST'; body?: Record<string, unknown> } = {}
): Promise<{ status: number; isJson: boolean; data: any }> {
  const method = options.method || 'GET';
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (method === 'POST') {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(`/api/db?action=${encodeURIComponent(action)}`, {
    method,
    credentials: 'same-origin',
    headers,
    body: method === 'POST' ? JSON.stringify(options.body || {}) : undefined,
  });

  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (!contentType.includes('application/json')) {
    return { status: res.status, isJson: false, data: null };
  }

  const data = await res.json().catch(() => null);
  return { status: res.status, isJson: true, data };
}

/**
 * Проверяет доступность и готовность БД MySQL на хостинге ISPmanager (/api/db)
 */
export function getIspDbStatus(forceRefresh = false): Promise<IspDbStatus> {
  if (!cachedStatusPromise || forceRefresh) {
    cachedStatusPromise = callIspDb('status')
      .then(({ isJson, data }) => {
        if (!isJson || !data || typeof data !== 'object') {
          return { available: false, configured: false, connected: false };
        }
        return {
          available: true,
          configured: Boolean(data.configured),
          connected: Boolean(data.connected),
          error: data.error ? String(data.error) : undefined,
        };
      })
      .catch(() => ({ available: false, configured: false, connected: false }));
  }
  return cachedStatusPromise;
}

export async function ispGetMe(): Promise<IspWorkspaceBundle | null> {
  try {
    const { isJson, data } = await callIspDb('me');
    if (!isJson || !data?.authenticated || !data?.user) {
      setSessionHint(false);
      return null;
    }
    setSessionHint(true);
    return {
      user: data.user as UserSession,
      agent: (data.agent as AgentConfig) || null,
      sipSettings: (data.sipSettings as SipSettings) || null,
      telegramSettings: (data.telegramSettings as TelegramSettings) || null,
      webhookSettings: (data.webhookSettings as WebhookSettings) || null,
      callLogs: Array.isArray(data.callLogs) ? (data.callLogs as CallLog[]) : [],
    };
  } catch {
    return null;
  }
}

export async function ispSignIn(
  email: string,
  password: string
): Promise<IspWorkspaceBundle> {
  const { isJson, data } = await callIspDb('signin', {
    method: 'POST',
    body: { email, password },
  });

  if (!isJson || !data) {
    throw new Error('Сервер базы данных недоступен');
  }
  if (!data.ok || !data.user) {
    throw new Error(data.error || 'Неверный адрес электронной почты или пароль');
  }
  setSessionHint(true);
  return {
    user: data.user as UserSession,
    agent: (data.agent as AgentConfig) || null,
    sipSettings: (data.sipSettings as SipSettings) || null,
    telegramSettings: (data.telegramSettings as TelegramSettings) || null,
    webhookSettings: (data.webhookSettings as WebhookSettings) || null,
    callLogs: Array.isArray(data.callLogs) ? (data.callLogs as CallLog[]) : [],
  };
}

export async function ispSignOut(): Promise<void> {
  try {
    await callIspDb('signout', { method: 'POST' });
  } catch {
    // ignore network errors on logout
  } finally {
    setSessionHint(false);
  }
}

export async function ispResetPassword(email: string): Promise<string> {
  const { isJson, data } = await callIspDb('reset_password', {
    method: 'POST',
    body: { email },
  });
  if (!isJson || !data?.ok) {
    throw new Error(data?.error || 'Не удалось отправить инструкцию по сбросу пароля');
  }
  return String(
    data.message || 'Если аккаунт существует, ссылка для сброса пароля отправлена на указанный email.'
  );
}

export async function ispConfirmResetPassword(
  email: string,
  resetToken: string,
  newPassword: string
): Promise<IspWorkspaceBundle> {
  const { isJson, data } = await callIspDb('confirm_reset_password', {
    method: 'POST',
    body: { email, resetToken, newPassword },
  });
  if (!isJson || !data?.ok || !data?.user) {
    throw new Error(data?.error || 'Ссылка восстановления устарела или недействительна');
  }
  setSessionHint(true);
  return {
    user: data.user as UserSession,
    agent: (data.agent as AgentConfig) || null,
    sipSettings: (data.sipSettings as SipSettings) || null,
    telegramSettings: (data.telegramSettings as TelegramSettings) || null,
    webhookSettings: (data.webhookSettings as WebhookSettings) || null,
    callLogs: Array.isArray(data.callLogs) ? (data.callLogs as CallLog[]) : [],
  };
}

export type LeadContactChannel = 'telegram' | 'call' | 'viber';

export async function ispSubmitLead(payload: {
  contactName: string;
  companyName?: string;
  ownerPhone: string;
  businessSphere: string;
  unp?: string;
  contactChannel?: LeadContactChannel;
  telegramUsername?: string;
  commentOrLink?: string;
  sourcePage?: string;
  sourceNiche?: string;
  voiceTestNiche?: string;
  voiceTestVoice?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  utmTerm?: string;
}): Promise<{ ok: boolean; leadId?: string; message: string }> {
  const { isJson, data } = await callIspDb('submit_lead', {
    method: 'POST',
    body: payload as Record<string, unknown>,
  });
  if (!isJson || !data?.ok) {
    throw new Error(data?.error || 'Не удалось отправить заявку. Проверьте подключение или напишите нам в Telegram.');
  }
  return {
    ok: true,
    leadId: data.leadId ? String(data.leadId) : undefined,
    message: String(data.message || 'Заявка успешно отправлена!'),
  };
}

export async function ispToggleMyBot(isActive: boolean): Promise<boolean> {
  const { status, isJson, data } = await callIspDb('toggle_my_bot', {
    method: 'POST',
    body: { isActive },
  });
  if (!isJson || !data?.ok) {
    if (status === 401) {
      setSessionHint(false);
    }
    throw new Error(data?.error || 'Не удалось переключить статус линии');
  }
  return Boolean(data.isActive);
}

export async function ispUpdateMyQuickNotes(notes: AgentQuickNotes): Promise<AgentQuickNotes> {
  const { status, isJson, data } = await callIspDb('update_my_quick_notes', {
    method: 'POST',
    body: {
      dailyPromo: notes.dailyPromo || '',
      temporaryHours: notes.temporaryHours || '',
      dutyTransferPhone: notes.dutyTransferPhone || '',
    },
  });
  if (!isJson || !data?.ok) {
    if (status === 401) {
      setSessionHint(false);
    }
    throw new Error(data?.error || 'Не удалось сохранить оперативные заметки для бота');
  }
  return (data.quickNotes as AgentQuickNotes) || notes;
}

export async function ispAdminLogout(adminToken?: string): Promise<void> {
  try {
    await callIspDb('admin_logout', {
      method: 'POST',
      body: adminToken ? { adminToken } : {},
    });
  } catch {
    // ignore network errors on admin logout
  }
}

export async function ispAdminLogin(pin: string): Promise<{
  ok: boolean;
  adminToken?: string;
  dbConfigured?: boolean;
  serverResponded: boolean;
}> {
  try {
    const { isJson, data } = await callIspDb('admin_login', {
      method: 'POST',
      body: { pin },
    });
    if (!isJson || !data || typeof data !== 'object') {
      return { ok: false, serverResponded: false };
    }
    return {
      ok: Boolean(data.ok),
      adminToken: data.adminToken ? String(data.adminToken) : undefined,
      dbConfigured: Boolean(data.dbConfigured),
      serverResponded: true,
    };
  } catch {
    return { ok: false, serverResponded: false };
  }
}

export interface IspAdminDataResult {
  dbConnected: boolean;
  authExpired?: boolean;
  configured?: boolean;
  error?: string;
  details?: string;
  hint?: string;
  envLoaded?: boolean;
  envFile?: string | null;
  searchPaths?: string[];
  dbHost?: string;
  dbName?: string;
  dbUser?: string;
  clients: any[];
  transactions: any[];
  telephonyLogs: any[];
  monthlyInvoices: any[];
  leadRequests?: any[];
  systemHealth?: PlatformSystemHealth;
  platformStats?: {
    totalRevenueByn: number;
    totalRealCalls: number;
    amdFilteredCalls: number;
    leadsCapturedCalls: number;
  };
}

export async function ispFetchAdminData(adminToken: string = ''): Promise<IspAdminDataResult | null> {
  try {
    const { status, isJson, data } = await callIspDb('admin_data', {
      method: 'POST',
      body: adminToken ? { adminToken } : {},
    });
    if (!isJson || !data || typeof data !== 'object') {
      return null;
    }
    const errText = data.error ? String(data.error) : '';
    const isAuthExpired =
      status === 401 ||
      status === 403 ||
      errText.toLowerCase().includes('авторизация администратора');
    if (!data.ok || !data.dbConnected) {
      return {
        dbConnected: false,
        authExpired: isAuthExpired,
        configured: Boolean(data.configured),
        error: errText || 'Не удалось загрузить данные из БД MySQL (HTTP 503)',
        details: data.details ? String(data.details) : undefined,
        hint: data.hint ? String(data.hint) : undefined,
        envLoaded: Boolean(data.envLoaded),
        envFile: data.envFile ? String(data.envFile) : null,
        searchPaths: Array.isArray(data.searchPaths) ? data.searchPaths : undefined,
        dbHost: data.dbHost ? String(data.dbHost) : undefined,
        dbName: data.dbName ? String(data.dbName) : undefined,
        dbUser: data.dbUser ? String(data.dbUser) : undefined,
        clients: [],
        transactions: [],
        telephonyLogs: [],
        monthlyInvoices: [],
        leadRequests: [],
      };
    }
    return {
      dbConnected: true,
      configured: true,
      clients: Array.isArray(data.clients) ? data.clients : [],
      transactions: Array.isArray(data.transactions) ? data.transactions : [],
      telephonyLogs: Array.isArray(data.telephonyLogs) ? data.telephonyLogs : [],
      monthlyInvoices: Array.isArray(data.monthlyInvoices) ? data.monthlyInvoices : [],
      leadRequests: Array.isArray(data.leadRequests) ? data.leadRequests : [],
      systemHealth: data.systemHealth && typeof data.systemHealth === 'object'
        ? (data.systemHealth as PlatformSystemHealth)
        : undefined,
      platformStats: data.platformStats && typeof data.platformStats === 'object'
        ? {
            totalRevenueByn: Number(data.platformStats.totalRevenueByn || 0),
            totalRealCalls: Number(data.platformStats.totalRealCalls || 0),
            amdFilteredCalls: Number(data.platformStats.amdFilteredCalls || 0),
            leadsCapturedCalls: Number(data.platformStats.leadsCapturedCalls || 0),
          }
        : undefined,
    };
  } catch {
    return null;
  }
}

export async function ispAdminCreateClient(
  adminToken: string,
  payload: {
    companyName: string;
    unp: string;
    ownerPhone: string;
    businessSphere: string;
    niche: string;
    city?: string;
    email: string;
    password?: string;
    sourceLeadId?: string;
  }
): Promise<{
  ok: boolean;
  error?: string;
  clientId?: string;
  email?: string;
  password?: string;
  companyName?: string;
  unp?: string;
  ownerPhone?: string;
}> {
  try {
    const { isJson, data } = await callIspDb('admin_create_client', {
      method: 'POST',
      body: { adminToken, ...payload },
    });
    if (!isJson || !data?.ok) {
      return { ok: false, error: data?.error || 'Не удалось создать аккаунт клиента' };
    }
    return {
      ok: true,
      clientId: String(data.clientId),
      email: String(data.email),
      password: String(data.password),
      companyName: String(data.companyName),
      unp: String(data.unp),
      ownerPhone: String(data.ownerPhone),
    };
  } catch {
    return { ok: false, error: 'Сетевая ошибка при создании клиента' };
  }
}

export async function ispAdminGetClientWorkspace(
  adminToken: string,
  clientId: string
): Promise<IspWorkspaceBundle | null> {
  try {
    const { isJson, data } = await callIspDb('admin_get_client_workspace', {
      method: 'POST',
      body: { adminToken, clientId },
    });
    if (!isJson || !data?.ok || !data?.user) {
      return null;
    }
    return {
      user: data.user as UserSession,
      agent: (data.agent as AgentConfig) || null,
      sipSettings: (data.sipSettings as SipSettings) || null,
      telegramSettings: (data.telegramSettings as TelegramSettings) || null,
      webhookSettings: (data.webhookSettings as WebhookSettings) || null,
      callLogs: Array.isArray(data.callLogs) ? (data.callLogs as CallLog[]) : [],
    };
  } catch {
    return null;
  }
}

export async function ispAdminSaveClientWorkspace(
  adminToken: string,
  clientId: string,
  payload: {
    agent?: AgentConfig;
    sipSettings?: SipSettings;
    telegramSettings?: TelegramSettings;
    webhookSettings?: WebhookSettings;
  }
): Promise<boolean> {
  const { isJson, data } = await callIspDb('admin_save_client_workspace', {
    method: 'POST',
    body: { adminToken, clientId, ...payload },
  });
  if (!isJson || !data?.ok) {
    throw new Error(data?.error || 'Не удалось сохранить конфигурацию клиента');
  }
  return true;
}

export async function ispAdminAddMinutes(
  adminToken: string,
  clientId: string,
  minutes: number
): Promise<{
  ok: boolean;
  newBalanceMinutes?: number;
  amountByn?: number;
  transactionId?: string;
}> {
  try {
    const { isJson, data } = await callIspDb('admin_add_minutes', {
      method: 'POST',
      body: { adminToken, clientId, minutes },
    });
    if (isJson && data?.ok) {
      return {
        ok: true,
        newBalanceMinutes: Number(data.newBalanceMinutes),
        amountByn: Number(data.amountByn),
        transactionId: data.transactionId ? String(data.transactionId) : undefined,
      };
    }
    return { ok: false };
  } catch {
    return { ok: false };
  }
}

export async function ispAdminToggleClient(
  adminToken: string,
  clientId: string,
  isActive: boolean
): Promise<boolean> {
  try {
    const { isJson, data } = await callIspDb('admin_toggle_client', {
      method: 'POST',
      body: { adminToken, clientId, isActive },
    });
    return Boolean(isJson && data?.ok);
  } catch {
    return false;
  }
}

export async function ispAdminUpdateClientSip(
  adminToken: string,
  payload: {
    clientId: string;
    assignedDid: string;
    sipProvider?: string;
    sipServer?: string;
    sipLogin?: string;
    sipPassword?: string;
    sipRegistrationId?: string;
  }
): Promise<{ ok: boolean; error?: string }> {
  try {
    const { isJson, data } = await callIspDb('admin_update_client_sip', {
      method: 'POST',
      body: { adminToken, ...payload },
    });
    if (isJson && data?.ok) {
      return { ok: true };
    }
    return { ok: false, error: data?.error ? String(data.error) : 'Не удалось сохранить SIP-линию' };
  } catch {
    return { ok: false, error: 'Сетевая ошибка при сохранении SIP-линии' };
  }
}

export async function ispAdminResetClientPassword(
  adminToken: string,
  clientId: string,
  newPassword?: string
): Promise<{
  ok: boolean;
  error?: string;
  clientId?: string;
  email?: string;
  companyName?: string;
  unp?: string;
  ownerPhone?: string;
  password?: string;
}> {
  try {
    const { isJson, data } = await callIspDb('admin_reset_client_password', {
      method: 'POST',
      body: { adminToken, clientId, ...(newPassword ? { newPassword } : {}) },
    });
    if (!isJson || !data?.ok) {
      return { ok: false, error: data?.error ? String(data.error) : 'Не удалось сбросить пароль' };
    }
    return {
      ok: true,
      clientId: String(data.clientId || clientId),
      email: String(data.email || ''),
      companyName: String(data.companyName || ''),
      unp: String(data.unp || ''),
      ownerPhone: String(data.ownerPhone || ''),
      password: String(data.password || ''),
    };
  } catch {
    return { ok: false, error: 'Сетевая ошибка при сбросе пароля' };
  }
}

export async function ispAdminUpdateClientProfile(
  adminToken: string,
  payload: {
    clientId: string;
    companyName: string;
    unp: string;
    legalAddress?: string;
    bankIban?: string;
    bankBic?: string;
    bankName?: string;
    signatoryName?: string;
    ownerPhone: string;
    email: string;
    businessSphere?: string;
    city?: string;
    billingStatus?: 'active' | 'grace' | 'suspended';
    ratePerMinute?: number;
    creditLimitByn?: number;
  }
): Promise<{ ok: boolean; error?: string }> {
  try {
    const { isJson, data } = await callIspDb('admin_update_client_profile', {
      method: 'POST',
      body: { adminToken, ...payload },
    });
    if (isJson && data?.ok) {
      return { ok: true };
    }
    return { ok: false, error: data?.error ? String(data.error) : 'Не удалось обновить профиль клиента' };
  } catch {
    return { ok: false, error: 'Сетевая ошибка при обновлении профиля' };
  }
}

export async function ispAdminCloseMonth(
  adminToken: string,
  periodYm?: string
): Promise<{ ok: boolean; closedCount?: number; overdueSuspendedCount?: number }> {
  try {
    const { isJson, data } = await callIspDb('admin_close_month', {
      method: 'POST',
      body: { adminToken, periodYm: periodYm || '' },
    });
    if (isJson && data?.ok) {
      return {
        ok: true,
        closedCount: Number(data.closedCount || 0),
        overdueSuspendedCount: Number(data.overdueSuspendedCount || 0),
      };
    }
    return { ok: false };
  } catch {
    return { ok: false };
  }
}

export async function ispAdminMarkInvoicePaid(
  adminToken: string,
  invoiceId: string,
  options?: { paymentRef?: string; paidAmountByn?: number }
): Promise<boolean> {
  try {
    const { isJson, data } = await callIspDb('admin_mark_invoice_paid', {
      method: 'POST',
      body: {
        ...(adminToken ? { adminToken } : {}),
        invoiceId,
        ...(options?.paymentRef ? { paymentRef: options.paymentRef } : {}),
        ...(typeof options?.paidAmountByn === 'number' && options.paidAmountByn > 0
          ? { paidAmountByn: options.paidAmountByn }
          : {}),
      },
    });
    return Boolean(isJson && data?.ok);
  } catch {
    return false;
  }
}

export async function ispAdminAdjustInvoice(
  adminToken: string,
  invoiceId: string,
  billableMinutes: number,
  reason: string
): Promise<{ ok: boolean; error?: string; totalAmountByn?: number }> {
  try {
    const { isJson, data } = await callIspDb('admin_adjust_invoice', {
      method: 'POST',
      body: {
        ...(adminToken ? { adminToken } : {}),
        invoiceId,
        billableMinutes,
        reason,
      },
    });
    if (isJson && data?.ok) {
      return { ok: true, totalAmountByn: Number(data.totalAmountByn || 0) };
    }
    return { ok: false, error: data?.error ? String(data.error) : 'Не удалось скорректировать счёт' };
  } catch {
    return { ok: false, error: 'Сетевая ошибка при корректировке счёта' };
  }
}

export async function ispAdminUpdateLeadStatus(
  adminToken: string,
  leadId: string,
  status?: 'new' | 'in_progress' | 'converted' | 'archived',
  adminNote?: string
): Promise<boolean> {
  try {
    const body: Record<string, unknown> = { leadId };
    if (adminToken) body.adminToken = adminToken;
    if (status) body.status = status;
    if (adminNote !== undefined) body.adminNote = adminNote;
    const { isJson, data } = await callIspDb('admin_update_lead_status', {
      method: 'POST',
      body,
    });
    return Boolean(isJson && data?.ok);
  } catch {
    return false;
  }
}

export async function ispAdminDeleteLead(
  adminToken: string,
  leadId: string
): Promise<boolean> {
  try {
    const { isJson, data } = await callIspDb('admin_delete_lead', {
      method: 'POST',
      body: { ...(adminToken ? { adminToken } : {}), leadId },
    });
    return Boolean(isJson && data?.ok);
  } catch {
    return false;
  }
}

export async function ispAdminImpersonateClient(
  adminToken: string,
  clientId: string
): Promise<{ ok: boolean; redirectUrl?: string; companyName?: string; error?: string }> {
  try {
    const { isJson, data } = await callIspDb('admin_impersonate_client', {
      method: 'POST',
      body: { ...(adminToken ? { adminToken } : {}), clientId },
    });
    if (isJson && data?.ok) {
      return {
        ok: true,
        redirectUrl: String(data.redirectUrl || '/dashboard'),
        companyName: String(data.companyName || ''),
      };
    }
    return { ok: false, error: data?.error ? String(data.error) : 'Не удалось войти в ЛК клиента' };
  } catch {
    return { ok: false, error: 'Сетевая ошибка при входе в ЛК клиента' };
  }
}

export async function ispAdminDeleteClient(
  adminToken: string,
  clientId: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const { isJson, data } = await callIspDb('admin_delete_client', {
      method: 'POST',
      body: { ...(adminToken ? { adminToken } : {}), clientId },
    });
    if (isJson && data?.ok) {
      return { ok: true };
    }
    return { ok: false, error: data?.error ? String(data.error) : 'Не удалось удалить аккаунт клиента' };
  } catch {
    return { ok: false, error: 'Сетевая ошибка при удалении аккаунта' };
  }
}

export async function ispAdminDeleteCall(
  adminToken: string,
  callId: string
): Promise<boolean> {
  try {
    const { isJson, data } = await callIspDb('admin_delete_call', {
      method: 'POST',
      body: { ...(adminToken ? { adminToken } : {}), callId },
    });
    return Boolean(isJson && data?.ok);
  } catch {
    return false;
  }
}

export async function ispAdminClearTestCalls(
  adminToken: string
): Promise<{ ok: boolean; deletedCount?: number }> {
  try {
    const { isJson, data } = await callIspDb('admin_clear_test_calls', {
      method: 'POST',
      body: adminToken ? { adminToken } : {},
    });
    if (isJson && data?.ok) {
      return { ok: true, deletedCount: Number(data.deletedCount || 0) };
    }
    return { ok: false };
  } catch {
    return { ok: false };
  }
}

export async function ispChangePassword(
  currentPassword: string,
  newPassword: string
): Promise<{ ok: boolean; message?: string; error?: string }> {
  try {
    const { isJson, data } = await callIspDb('change_password', {
      method: 'POST',
      body: { currentPassword, newPassword },
    });
    if (isJson && data?.ok) {
      return { ok: true, message: String(data.message || 'Пароль успешно обновлён') };
    }
    return { ok: false, error: String(data?.error || 'Не удалось изменить пароль') };
  } catch {
    return { ok: false, error: 'Сетевая ошибка при смене пароля' };
  }
}

export async function ispUpdateCallLeadStatus(
  callId: string,
  handledStatus: 'new' | 'in_progress' | 'done'
): Promise<boolean> {
  try {
    const { isJson, data } = await callIspDb('update_call_lead_status', {
      method: 'POST',
      body: { callId, handledStatus },
    });
    return Boolean(isJson && data?.ok);
  } catch {
    return false;
  }
}

export async function ispFetchCallLogs(params: {
  page?: number;
  limit?: number;
  status?: string;
  dateFrom?: string;
  dateTo?: string;
  search?: string;
  includeTests?: boolean;
}): Promise<{
  ok: boolean;
  callLogs: CallLog[];
  total: number;
  page: number;
  hasMore: boolean;
}> {
  try {
    const { isJson, data } = await callIspDb('get_call_logs', {
      method: 'POST',
      body: params as Record<string, unknown>,
    });
    if (isJson && data?.ok) {
      return {
        ok: true,
        callLogs: Array.isArray(data.callLogs) ? (data.callLogs as CallLog[]) : [],
        total: Number(data.total || 0),
        page: Number(data.page || params.page || 1),
        hasMore: Boolean(data.hasMore),
      };
    }
    return { ok: false, callLogs: [], total: 0, page: 1, hasMore: false };
  } catch {
    return { ok: false, callLogs: [], total: 0, page: 1, hasMore: false };
  }
}
