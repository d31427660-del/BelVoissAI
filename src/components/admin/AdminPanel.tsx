import React, { useState, useEffect } from 'react';
import {
  Widget5Icon as DashboardIcon,
  UsersGroupTwoRoundedIcon as UsersIcon,
  WalletMoneyIcon as WalletIcon,
  PhoneCallingRoundedIcon as TelephonyIcon,
  SettingsIcon,
  ShieldCheckIcon,
  CheckCircleIcon,
  ArrowLeftIcon,
  Logout2Icon,
  MagnifierIcon,
  DocumentTextIcon,
  CopyIcon,
  CpuBoltIcon as BotIcon,
  SoundwaveCircleIcon as RadioIcon,
} from '@solar-icons/react/bold-duotone';
import {
  PlatformClient,
  PlatformTransaction,
  PlatformTelephonyLog,
  PlatformMonthlyInvoice,
  LeadRequestItem,
} from '../../lib/adminData';
import {
  ispAdminLogin,
  ispFetchAdminData,
  ispAdminToggleClient,
  ispAdminUpdateClientSip,
  ispAdminCloseMonth,
  ispAdminMarkInvoicePaid,
  ispAdminCreateClient,
  ispAdminGetClientWorkspace,
  ispAdminSaveClientWorkspace,
} from '../../lib/ispDbClient';
import { AgentConfig, CallLog, SipSettings, TelegramSettings, WebhookSettings } from '../../types';
import { DEFAULT_AGENT_CONFIG, DEFAULT_SIP_SETTINGS, DEFAULT_TELEGRAM_SETTINGS, DEFAULT_WEBHOOK_SETTINGS } from '../../lib/mockData';
import { generateSystemPrompt, syncVoiceSipLine } from '../../lib/voiceEngineService';
import { BusinessSpherePicker } from '../BusinessSpherePicker';
import { resolveNicheForSphereLabel } from '../../lib/belarusSpheres';
import { SimpleAgentTab } from '../dashboard/SimpleAgentTab';
import { PhoneTab } from '../dashboard/PhoneTab';
import { LeadsTab } from '../dashboard/LeadsTab';
import { LiveBotTester } from '../dashboard/LiveBotTester';

interface AdminPanelProps {
  onExitToLanding: () => void;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({ onExitToLanding }) => {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return Boolean(sessionStorage.getItem('voxi_admin_auth') === 'true' && sessionStorage.getItem('voxi_admin_token'));
  });
  const [pinInput, setPinInput] = useState<string>('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [showPin, setShowPin] = useState(false);

  const [activeTab, setActiveTab] = useState<'overview' | 'clients' | 'billing' | 'telephony' | 'settings'>('overview');
  const [clients, setClients] = useState<PlatformClient[]>([]);
  const [transactions, setTransactions] = useState<PlatformTransaction[]>([]);
  const [telephonyLogs, setTelephonyLogs] = useState<PlatformTelephonyLog[]>([]);
  const [monthlyInvoices, setMonthlyInvoices] = useState<PlatformMonthlyInvoice[]>([]);
  const [leadRequests, setLeadRequests] = useState<LeadRequestItem[]>([]);
  const [adminToken, setAdminToken] = useState<string>(() => {
    try {
      return sessionStorage.getItem('voxi_admin_token') || '';
    } catch {
      return '';
    }
  });
  const [isDbConnected, setIsDbConnected] = useState<boolean>(false);
  const [isLoadingAdminData, setIsLoadingAdminData] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return Boolean(sessionStorage.getItem('voxi_admin_auth') === 'true' && sessionStorage.getItem('voxi_admin_token'));
  });
  const [clientSearch, setClientSearch] = useState<string>('');
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [dataError, setDataError] = useState<string | null>(null);
  const [dbDiag, setDbDiag] = useState<{
    error?: string;
    details?: string;
    hint?: string;
    envLoaded?: boolean;
    envFile?: string | null;
    dbHost?: string;
    dbName?: string;
    dbUser?: string;
  } | null>(null);

  // Quick A1 SIP Modal State
  const [selectedClientForSip, setSelectedClientForSip] = useState<PlatformClient | null>(null);
  const [sipFormDid, setSipFormDid] = useState<string>('+375 (44) 500-10-01');
  const [sipFormServer, setSipFormServer] = useState<string>('sip.a1.by:5060');
  const [sipFormLogin, setSipFormLogin] = useState<string>('');
  const [sipFormPassword, setSipFormPassword] = useState<string>('');
  const [sipFormRegId, setSipFormRegId] = useState<string>('');

  // Create Turnkey Client Modal State
  const [isCreateModalOpen, setIsCreateModalOpen] = useState<boolean>(false);
  const [newCompanyName, setNewCompanyName] = useState<string>('');
  const [newUnp, setNewUnp] = useState<string>('');
  const [newOwnerPhone, setNewOwnerPhone] = useState<string>('+375 ');
  const [newSphere, setNewSphere] = useState<string>('СТО и автосервис');
  const [newCity, setNewCity] = useState<string>('Минск');
  const [newEmail, setNewEmail] = useState<string>('');
  const [newPassword, setNewPassword] = useState<string>('');
  const [createError, setCreateError] = useState<string | null>(null);
  const [isCreatingClient, setIsCreatingClient] = useState<boolean>(false);
  const [createdCredentials, setCreatedCredentials] = useState<{
    clientId: string;
    companyName: string;
    unp: string;
    email: string;
    password: string;
    ownerPhone: string;
  } | null>(null);

  // Embedded Turnkey Bot & Telephony Configurator State (#admin only)
  const [configuringClient, setConfiguringClient] = useState<PlatformClient | null>(null);
  const [configSubTab, setConfigSubTab] = useState<'agent' | 'phone' | 'integrations' | 'tester'>('agent');
  const [isLoadingWorkspace, setIsLoadingWorkspace] = useState<boolean>(false);
  const [isSyncingSipLine, setIsSyncingSipLine] = useState<boolean>(false);
  const [clientAgent, setClientAgent] = useState<AgentConfig>(DEFAULT_AGENT_CONFIG);
  const [clientSip, setClientSip] = useState<SipSettings>(DEFAULT_SIP_SETTINGS);
  const [clientTg, setClientTg] = useState<TelegramSettings>(DEFAULT_TELEGRAM_SETTINGS);
  const [clientWh, setClientWh] = useState<WebhookSettings>(DEFAULT_WEBHOOK_SETTINGS);
  const [clientCalls, setClientCalls] = useState<CallLog[]>([]);
  const [actPreviewData, setActPreviewData] = useState<{
    invoiceNumber: string;
    clientName: string;
    unp: string;
    dateStr: string;
    periodLabel: string;
    minutes: number;
    ratePerMinute?: number;
    minutesAmountByn?: number;
    subscriptionFeeByn?: number;
    amountByn: number;
  } | null>(null);

  const loadAdminData = React.useCallback(async () => {
    if (!adminToken) return;
    setIsLoadingAdminData(true);
    try {
      const remote = await ispFetchAdminData(adminToken);
      if (!remote || !remote.dbConnected) {
        setIsDbConnected(false);
        setDbDiag(remote);
        const errMsg = remote?.error
          ? `${remote.error}${remote.details ? ` [${remote.details}]` : ''}`
          : 'Не удалось загрузить данные из БД. Проверьте подключение MySQL и повторите.';
        setDataError(errMsg);
        return;
      }
      setIsDbConnected(true);
      setDbDiag(null);
      setDataError(null);
      setClients(remote.clients as PlatformClient[]);
      setTransactions(remote.transactions as PlatformTransaction[]);
      setTelephonyLogs(remote.telephonyLogs as PlatformTelephonyLog[]);
      setMonthlyInvoices((remote.monthlyInvoices || []) as PlatformMonthlyInvoice[]);
      setLeadRequests((remote.leadRequests || []) as LeadRequestItem[]);
    } finally {
      setIsLoadingAdminData(false);
    }
  }, [adminToken]);

  useEffect(() => {
    if (!isAuthenticated) return;
    void loadAdminData();
  }, [isAuthenticated, loadAdminData]);

  const showToast = (msg: string) => {
    setActionNotice(msg);
    setTimeout(() => setActionNotice(null), 3500);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setSelectedClientForSip(null);
      setIsCreateModalOpen(false);
      setActPreviewData(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoggingIn) return;
    const trimmed = pinInput.trim();
    if (!trimmed) {
      setPinError('Введите мастер PIN-код администратора');
      return;
    }

    setIsLoggingIn(true);
    try {
      const serverAuth = await ispAdminLogin(trimmed);
      if (serverAuth.ok && serverAuth.adminToken) {
        setAdminToken(serverAuth.adminToken);
        setIsAuthenticated(true);
        sessionStorage.setItem('voxi_admin_auth', 'true');
        sessionStorage.setItem('voxi_admin_token', serverAuth.adminToken);
        setPinError(null);
      } else {
        setPinError(
          serverAuth.serverResponded
            ? 'Неверный мастер PIN-код или ADMIN_MASTER_PIN не настроен в .env на сервере'
            : 'Сервер авторизации (/api/db) недоступен'
        );
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = () => {
    sessionStorage.removeItem('voxi_admin_auth');
    sessionStorage.removeItem('voxi_admin_token');
    setIsAuthenticated(false);
    setAdminToken('');
    setPinInput('');
    setConfiguringClient(null);
  };

  const openCreateFromLead = (lead?: LeadRequestItem) => {
    setCreateError(null);
    setCreatedCredentials(null);
    if (lead) {
      setNewCompanyName(lead.companyName || lead.contactName);
      setNewOwnerPhone(lead.ownerPhone || '+375 ');
      setNewSphere(lead.businessSphere || 'СТО и автосервис');
      setNewUnp(lead.unp || '');
      setNewEmail('');
      setNewPassword('');
    } else {
      setNewCompanyName('');
      setNewUnp('');
      setNewOwnerPhone('+375 ');
      setNewSphere('СТО и автосервис');
      setNewCity('Минск');
      setNewEmail('');
      setNewPassword('');
    }
    setIsCreateModalOpen(true);
  };

  const handleCreateClientSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCreatingClient) return;
    setCreateError(null);

    const unpDigits = newUnp.replace(/\D+/g, '');
    if (!newCompanyName.trim()) {
      setCreateError('Укажите название компании или ИП');
      return;
    }
    if (unpDigits.length !== 9) {
      setCreateError('УНП должен состоять ровно из 9 цифр');
      return;
    }
    const phoneDigits = newOwnerPhone.replace(/\D+/g, '');
    if (!/^375\d{9}$/.test(phoneDigits)) {
      setCreateError('Укажите корректный 12-значный номер руководителя (+375...) для SMS о счетах');
      return;
    }
    if (!newSphere.trim()) {
      setCreateError('Выберите или укажите сферу бизнеса');
      return;
    }
    if (!newEmail.trim() || !newEmail.includes('@')) {
      setCreateError('Укажите корректный Email клиента для входа');
      return;
    }

    setIsCreatingClient(true);
    try {
      const res = await ispAdminCreateClient(adminToken, {
        companyName: newCompanyName.trim(),
        unp: unpDigits,
        ownerPhone: '+' + phoneDigits,
        businessSphere: newSphere.trim(),
        niche: resolveNicheForSphereLabel(newSphere),
        city: newCity.trim() || 'Минск',
        email: newEmail.trim(),
        password: newPassword.trim() || undefined,
      });

      if (!res.ok || !res.clientId) {
        setCreateError(res.error || 'Ошибка создания клиента');
        return;
      }

      setCreatedCredentials({
        clientId: res.clientId,
        companyName: res.companyName || newCompanyName.trim(),
        unp: res.unp || unpDigits,
        email: res.email || newEmail.trim(),
        password: res.password || '',
        ownerPhone: res.ownerPhone || ('+' + phoneDigits),
      });
      await loadAdminData();
      showToast(`Аккаунт «${newCompanyName.trim()}» создан (0.65 BYN/мин, лимит 100 BYN)`);
    } finally {
      setIsCreatingClient(false);
    }
  };

  const handleCopyCredentialsMessage = () => {
    if (!createdCredentials) return;
    const siteOrigin = typeof window !== 'undefined' ? window.location.origin : 'https://voxi.by';
    const text =
      `Ваш голосовой ИИ-перехватчик Voxi.by настроен под ключ!\n\n` +
      `🏢 Организация: ${createdCredentials.companyName} (УНП ${createdCredentials.unp})\n` +
      `🔗 Личный кабинет руководителя: ${siteOrigin}/login\n` +
      `📧 Логин (Email): ${createdCredentials.email}\n` +
      `🔑 Пароль: ${createdCredentials.password}\n\n` +
      `💳 Тариф: 0 BYN/мес абонплата · 0.65 BYN/мин по факту в конце месяца (защитный лимит постоплаты 100 BYN).\n` +
      `📞 Чтобы включить перехват неотвеченных через 12 секунд звонков, наберите на рабочем телефоне: **61*НОМЕР_ШЛЮЗА**12# и вызов.`;
    void navigator.clipboard?.writeText(text);
    showToast('Готовое сообщение с доступами скопировано в буфер обмена!');
  };

  const handleOpenClientConfigurator = async (client: PlatformClient) => {
    setConfiguringClient(client);
    setConfigSubTab('agent');
    setIsLoadingWorkspace(true);
    try {
      const bundle = await ispAdminGetClientWorkspace(adminToken, client.id);
      if (bundle) {
        const rawAgent = bundle.agent || {
          ...DEFAULT_AGENT_CONFIG,
          companyName: client.companyName,
          niche: client.niche,
          businessActivity: client.businessSphere || '',
          city: client.city || 'Минск',
          phone: client.phone || '',
        };
        const loadedAgent: AgentConfig = {
          ...rawAgent,
          businessActivity:
            rawAgent.businessActivity?.trim() ||
            bundle.user?.businessSphere ||
            client.businessSphere ||
            '',
        };
        if (!loadedAgent.systemPrompt?.trim()) {
          loadedAgent.systemPrompt = generateSystemPrompt(loadedAgent);
        }
        setClientAgent(loadedAgent);
        setClientSip(bundle.sipSettings || DEFAULT_SIP_SETTINGS);
        setClientTg(bundle.telegramSettings || DEFAULT_TELEGRAM_SETTINGS);
        setClientWh(bundle.webhookSettings || DEFAULT_WEBHOOK_SETTINGS);
        setClientCalls(bundle.callLogs || []);
      }
    } finally {
      setIsLoadingWorkspace(false);
    }
  };

  const handleSaveConfiguredAgent = async (updatedAgent: AgentConfig) => {
    if (!configuringClient) return;
    const wasDefault =
      !clientAgent.systemPrompt?.trim() ||
      clientAgent.systemPrompt.trim() === generateSystemPrompt(clientAgent).trim();
    const didChangePrompt = updatedAgent.systemPrompt?.trim() !== clientAgent.systemPrompt?.trim();
    const nextPrompt =
      didChangePrompt && updatedAgent.systemPrompt?.trim()
        ? updatedAgent.systemPrompt.trim()
        : wasDefault
        ? generateSystemPrompt(updatedAgent)
        : updatedAgent.systemPrompt!.trim();

    const finalAgent: AgentConfig = { ...updatedAgent, systemPrompt: nextPrompt };
    await ispAdminSaveClientWorkspace(adminToken, configuringClient.id, { agent: finalAgent });
    setClientAgent(finalAgent);
    await loadAdminData();
    showToast('Сценарий и прайс-лист клиента сохранены в MySQL');
  };

  const handlePublishVoiceSipLine = async () => {
    if (!configuringClient || isSyncingSipLine) return;
    setIsSyncingSipLine(true);
    try {
      await ispAdminSaveClientWorkspace(adminToken, configuringClient.id, {
        agent: clientAgent,
        sipSettings: clientSip,
        telegramSettings: clientTg,
        webhookSettings: clientWh,
      });
      const res = await syncVoiceSipLine(clientAgent, clientSip, {
        adminToken,
        userId: configuringClient.id,
      });
      if (res.success && res.sipRegistrationId) {
        const nextAgent: AgentConfig = { ...clientAgent, sipRegistrationId: res.sipRegistrationId };
        setClientAgent(nextAgent);
        setConfiguringClient((prev) =>
          prev ? { ...prev, sipRegistrationId: res.sipRegistrationId } : null
        );
        await ispAdminSaveClientWorkspace(adminToken, configuringClient.id, { agent: nextAgent }).catch(() => {});
        await loadAdminData();
        showToast(res.message);
      } else {
        showToast(res.message);
      }
    } finally {
      setIsSyncingSipLine(false);
    }
  };

  const handleToggleClientActive = async (clientId: string) => {
    const client = clients.find((c) => c.id === clientId);
    if (!client) return;
    const ok = await ispAdminToggleClient(adminToken, clientId, !client.isActive);
    if (!ok) {
      showToast('Не удалось изменить статус клиента');
      return;
    }
    await loadAdminData();
    showToast('Статус линии клиента обновлён');
  };

  const handleSaveClientSip = async () => {
    if (!selectedClientForSip) return;
    const ok = await ispAdminUpdateClientSip(adminToken, {
      clientId: selectedClientForSip.id,
      assignedDid: sipFormDid.trim(),
      sipProvider: 'a1',
      sipServer: sipFormServer.trim() || 'sip.a1.by:5060',
      sipLogin: sipFormLogin.trim(),
      sipPassword: sipFormPassword.trim(),
      sipRegistrationId: sipFormRegId.trim(),
    });
    if (!ok) {
      showToast('Не удалось сохранить настройки линии А1');
      return;
    }
    await loadAdminData();
    showToast(`Линия ВАТС А1 (${sipFormDid.trim()}) закреплена за клиентом`);
    setSelectedClientForSip(null);
  };

  const handleCloseMonth = async () => {
    const res = await ispAdminCloseMonth(adminToken);
    if (!res.ok) {
      showToast('Ошибка при закрытии расчётного периода');
      return;
    }
    await loadAdminData();
    showToast(
      `Закрыто счетов: ${res.closedCount ?? 0}, приостановлено за просрочку: ${res.overdueSuspendedCount ?? 0}`
    );
  };

  const handleMarkInvoicePaid = async (invoiceId: string) => {
    const ok = await ispAdminMarkInvoicePaid(adminToken, invoiceId);
    if (!ok) {
      showToast('Не удалось отметить счёт оплаченным');
      return;
    }
    await loadAdminData();
    showToast('Счёт отмечен как оплаченный, линия клиента активна');
  };

  const buildAdminActHtml = (act: NonNullable<typeof actPreviewData>) => {
    const esc = (val: string) =>
      String(val || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

    const safeClientName = esc(act.clientName);
    const safeUnp = esc(act.unp);
    const safeInvoice = esc(act.invoiceNumber);
    const safeDate = esc(act.dateStr);
    const safePeriod = esc(act.periodLabel);

    const rate = act.ratePerMinute ?? 0.65;
    const subFee = act.subscriptionFeeByn ?? 0;
    const minsAmount = act.minutesAmountByn ?? +(act.amountByn - subFee).toFixed(2);
    const hasMinutesRow = act.minutes > 0 || subFee <= 0;
    const rowsHtml = [
      hasMinutesRow
        ? `      <tr>
        <td class="text-center">1</td>
        <td>Услуги доступа к облачному ИИ-перехватчику телефонных вызовов Voxi.by (${safePeriod})</td>
        <td class="text-center">${act.minutes.toFixed(2)}</td>
        <td class="text-center">мин.</td>
        <td class="text-right">${rate.toFixed(2)}</td>
        <td class="text-right"><strong>${minsAmount.toFixed(2)}</strong></td>
      </tr>`
        : '',
      subFee > 0
        ? `      <tr>
        <td class="text-center">${hasMinutesRow ? 2 : 1}</td>
        <td>Абонентское обслуживание платформы Voxi.by (${safePeriod})</td>
        <td class="text-center">1</td>
        <td class="text-center">мес.</td>
        <td class="text-right">${subFee.toFixed(2)}</td>
        <td class="text-right"><strong>${subFee.toFixed(2)}</strong></td>
      </tr>`
        : '',
    ]
      .filter(Boolean)
      .join('\n');

    return `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="utf-8">
<title>Акт сдачи-приёмки оказанных услуг по счёту ${safeInvoice}</title>
<style>
  body { font-family: Arial, "Helvetica Neue", sans-serif; font-size: 10pt; line-height: 1.4; color: #111; margin: 30px; }
  h1 { font-size: 13pt; margin: 0 0 10px 0; text-align: center; text-transform: uppercase; }
  .sub { text-align: center; font-size: 9.5pt; color: #444; margin-bottom: 18px; }
  .meta { margin-bottom: 14px; font-size: 10pt; }
  table.act-table { width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 9.5pt; }
  table.act-table th, table.act-table td { border: 1px solid #333; padding: 6px 8px; }
  table.act-table th { background: #f2f2f2; text-align: center; }
  .text-right { text-align: right; }
  .text-center { text-align: center; }
  .signs { width: 100%; margin-top: 32px; border-collapse: collapse; }
  .signs td { width: 50%; vertical-align: top; padding-right: 16px; font-size: 9.5pt; }
  @media print { body { margin: 10mm; } }
</style>
</head>
<body>
  <h1>АКТ сдачи-приёмки оказанных услуг № ${safeInvoice}</h1>
  <div class="sub">г. Минск • Дата составления: ${safeDate} г.</div>

  <div class="meta">
    <p><strong>Исполнитель:</strong> Индивидуальный предприниматель Беляков Кирилл Олегович, УНП 193991846, 220045, Республика Беларусь, г. Минск, ул. Наполеона Орды, д. 11, кв. 58.</p>
    <p><strong>Заказчик:</strong> ${safeClientName}${safeUnp ? `, УНП ${safeUnp}` : ''}.</p>
    <p><strong>Основание:</strong> Публичный договор (оферта) возмездного оказания услуг Voxi.by (${safePeriod}), счёт № ${safeInvoice}.</p>
  </div>

  <table class="act-table">
    <thead>
      <tr>
        <th style="width: 6%;">№</th>
        <th>Наименование оказанных услуг</th>
        <th style="width: 12%;">Кол-во</th>
        <th style="width: 8%;">Ед.</th>
        <th style="width: 15%;">Цена (BYN)</th>
        <th style="width: 16%;">Сумма (BYN)</th>
      </tr>
    </thead>
    <tbody>
${rowsHtml}
    </tbody>
  </table>

  <p class="text-right"><strong>Итого оказано услуг на сумму: ${act.amountByn.toFixed(2)} BYN (Без НДС согласно НК РБ).</strong></p>
  <p style="font-size: 9pt; color: #333;">Первичный учётный документ составлен единолично в соответствии с постановлением Министерства финансов Республики Беларусь от 12.02.2018 № 13.</p>

  <table class="signs">
    <tr>
      <td>
        <strong>ИСПОЛНИТЕЛЬ:</strong><br>
        ИП Беляков Кирилл Олегович<br>
        УНП 193991846
      </td>
      <td>
        <strong>ЗАКАЗЧИК:</strong><br>
        ${safeClientName}<br>
        ${safeUnp ? `УНП ${safeUnp}` : 'УНП: _______________'}
      </td>
    </tr>
  </table>
</body>
</html>`;
  };

  const handleOpenCompletionAct = (tx: PlatformTransaction) => {
    const matchedClient = clients.find(
      (c) => c.id === tx.clientId || c.companyName === tx.clientName || c.name === tx.clientName
    );
    const effectiveRate =
      tx.minutesAdded > 0 && tx.amountByn > 0
        ? +(tx.amountByn / tx.minutesAdded).toFixed(2)
        : matchedClient?.ratePerMinute || 0.65;
    const mins = tx.minutesAdded > 0 ? tx.minutesAdded : +(tx.amountByn / effectiveRate).toFixed(2);
    setActPreviewData({
      invoiceNumber: tx.invoiceNumber,
      clientName: tx.clientName,
      unp: tx.unp || matchedClient?.unp || '',
      dateStr: tx.createdAt.split(' ')[0] || new Date().toLocaleDateString('ru-RU'),
      periodLabel: `по счёту ${tx.invoiceNumber}`,
      minutes: mins,
      ratePerMinute: effectiveRate,
      minutesAmountByn: tx.amountByn,
      amountByn: tx.amountByn,
    });
  };

  const handleOpenInvoiceAct = (inv: PlatformMonthlyInvoice) => {
    const matchedClient = clients.find((c) => c.id === inv.userId);
    setActPreviewData({
      invoiceNumber: inv.invoiceNumber,
      clientName: inv.companyName,
      unp: matchedClient?.unp || '',
      dateStr: inv.paidAt?.split(' ')[0] || inv.issuedAt || new Date().toLocaleDateString('ru-RU'),
      periodLabel: `за период ${inv.periodYm}`,
      minutes: inv.billableMinutes,
      ratePerMinute: inv.ratePerMinute || 0.65,
      minutesAmountByn: inv.minutesAmountByn,
      subscriptionFeeByn: inv.subscriptionFeeByn || 0,
      amountByn: inv.totalAmountByn,
    });
  };

  const handlePrintAdminAct = (act: NonNullable<typeof actPreviewData>) => {
    const html = buildAdminActHtml(act);
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);
    const doc = iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(html);
      doc.close();
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    }
    window.setTimeout(() => iframe.remove(), 1500);
  };

  const handleDownloadAdminAct = (act: NonNullable<typeof actPreviewData>) => {
    const blob = new Blob([buildAdminActHtml(act)], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Act-${act.invoiceNumber}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const totalRevenueByn = transactions
    .filter((t) => t.status === 'successful')
    .reduce((sum, t) => sum + t.amountByn, 0);
  const totalMinutesSpent = clients.reduce((sum, c) => sum + c.spentMinutesTotal, 0);
  const totalActiveClients = clients.filter((c) => c.isActive).length;

  const filteredClients = clients.filter(
    (c) =>
      c.companyName.toLowerCase().includes(clientSearch.toLowerCase()) ||
      c.unp.includes(clientSearch) ||
      c.name.toLowerCase().includes(clientSearch.toLowerCase()) ||
      c.phone.includes(clientSearch)
  );

  const isNavActive = (id: typeof activeTab) =>
    id === 'clients' ? activeTab === 'clients' || Boolean(configuringClient) : activeTab === id && !configuringClient;

  const navItems: { id: typeof activeTab; label: string; icon: React.ReactNode; count?: number }[] = [
    { id: 'overview', label: 'Сводка платформы', icon: <DashboardIcon size={17} className="shrink-0" /> },
    { id: 'clients', label: 'Клиенты под ключ', icon: <UsersIcon size={17} className="shrink-0" />, count: clients.length },
    { id: 'billing', label: 'Финансы и акты РБ', icon: <WalletIcon size={17} className="shrink-0" /> },
    { id: 'telephony', label: 'Мониторинг звонков', icon: <TelephonyIcon size={17} className="shrink-0" /> },
    { id: 'settings', label: 'Настройки платформы', icon: <SettingsIcon size={17} className="shrink-0" /> },
  ];

  // Master PIN Login Screen
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-[#F5F5F5] text-black flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white border border-black/[0.08] rounded-[28px] p-7 sm:p-9 shadow-[0_28px_70px_-30px_rgba(0,0,0,0.22)]">
          <div className="text-center space-y-3 mb-8">
            <div className="flex justify-center">
              <svg viewBox="0 0 32 32" aria-hidden="true" className="w-14 h-14">
                <rect width="32" height="32" rx="9" fill="#0A0A0A" />
                <rect x="6.5" y="14" width="2.4" height="5.2" rx="1.2" fill="#FFFFFF" />
                <rect x="10.5" y="10.5" width="2.4" height="9.8" rx="1.2" fill="#FFFFFF" />
                <path d="M14.8 15.2L18.4 20.9L25.4 10.2" stroke="#6BFF91" strokeWidth="2.75" strokeLinecap="round" strokeLinejoin="round" fill="none" />
              </svg>
            </div>
            <div className="font-mono text-[10.5px] tracking-[0.11em] text-[#737373]">MASTER ADMIN · ВХОД ОПЕРАТОРА</div>
            <h1 className="font-display text-[26px] font-bold tracking-[-0.03em] text-black leading-tight">
              Панель управления Voxi.by
            </h1>
            <p className="text-[13px] text-[#525252]">
              Вход для оператора платформы (ИП Беляков К. О. • УНП 193991846)
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <input
              type="text"
              name="username"
              autoComplete="username"
              defaultValue="admin"
              tabIndex={-1}
              aria-hidden="true"
              readOnly
              className="visually-hidden"
            />
            <div>
              <label htmlFor="admin-master-pin" className="block text-[12.5px] font-medium text-black mb-1.5">
                Мастер PIN-код или пароль администратора
              </label>
              <div className="relative">
                <input
                  id="admin-master-pin"
                  name="pin"
                  type={showPin ? 'text' : 'password'}
                  autoComplete="current-password"
                  autoFocus
                  required
                  placeholder="Введите мастер PIN-код"
                  value={pinInput}
                  onChange={(e) => {
                    setPinInput(e.target.value);
                    setPinError(null);
                  }}
                  aria-invalid={pinError ? true : undefined}
                  aria-describedby={pinError ? 'admin-pin-error' : undefined}
                  className={`w-full bg-[#F5F5F5] focus:bg-white border rounded-[12px] pl-4 pr-20 py-3 text-sm text-black placeholder-[#8C8C8C] focus:outline-none transition-colors ${
                    pinError ? 'border-[#FE432A]' : 'border-black/[0.1] focus:border-black'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPin((v) => !v)}
                  aria-pressed={showPin}
                  className="absolute right-2 top-1/2 -translate-y-1/2 px-2.5 py-1 rounded-full text-[11px] font-medium text-[#525252] hover:text-black hover:bg-black/[0.05] cursor-pointer"
                >
                  {showPin ? 'Скрыть' : 'Показать'}
                </button>
              </div>
              {pinError && (
                <p id="admin-pin-error" role="alert" className="text-xs text-[#C82A14] mt-1.5">
                  {pinError}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={isLoggingIn}
              className="w-full py-3 rounded-full bg-[#0A0A0A] hover:bg-[#262626] text-white font-semibold text-sm transition-colors cursor-pointer disabled:opacity-50"
            >
              {isLoggingIn ? 'Проверка PIN-кода…' : 'Войти в панель администратора'}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-black/[0.08] flex items-center justify-between text-xs text-[#737373]">
            <button
              type="button"
              onClick={onExitToLanding}
              className="hover:text-black flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <ArrowLeftIcon size={14} />
              Вернуться на сайт
            </button>
            <span className="font-mono text-[11px]">Постоплата 0.65 BYN/мин</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F5F5] text-black flex flex-col font-sans selection:bg-black selection:text-white">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-black/[0.08] px-3 sm:px-6 h-[57px] flex items-center justify-between gap-2 sm:gap-3">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={onExitToLanding}
            aria-label="Вернуться на главную"
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#F5F5F5] hover:bg-[#EBEBEB] text-black flex items-center justify-center transition-colors cursor-pointer shrink-0"
            title="Вернуться на главную"
          >
            <ArrowLeftIcon size={16} />
          </button>

          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
            <svg viewBox="0 0 32 32" aria-hidden="true" className="w-6 h-6 sm:w-7 sm:h-7 shrink-0">
                <rect width="32" height="32" rx="9" fill="#0A0A0A" />
                <rect x="6.5" y="14" width="2.4" height="5.2" rx="1.2" fill="#FFFFFF" />
                <rect x="10.5" y="10.5" width="2.4" height="9.8" rx="1.2" fill="#FFFFFF" />
                <path d="M14.8 15.2L18.4 20.9L25.4 10.2" stroke="#6BFF91" strokeWidth="2.75" strokeLinecap="round" strokeLinejoin="round" fill="none" />
              </svg>
            <span className="font-display text-[15px] sm:text-[17px] font-bold tracking-[-0.04em] leading-none text-black whitespace-nowrap shrink-0">
              voxi<span className="text-[#737373]">.by</span>
            </span>
            <span className="px-2 sm:px-2.5 py-0.5 rounded-full text-[9.5px] sm:text-[10px] font-mono font-semibold tracking-[0.06em] bg-black text-white whitespace-nowrap shrink-0">
              MASTER ADMIN
            </span>
            <span
              title={isDbConnected ? 'MySQL: Онлайн' : isLoadingAdminData ? 'MySQL: подключение…' : 'MySQL: нет связи'}
              className={`inline-flex items-center gap-1.5 px-1.5 sm:px-2.5 py-1 sm:py-0.5 rounded-full text-[10.5px] font-medium border shrink-0 ${
                isDbConnected
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-600/25'
                  : 'bg-[#F5F5F5] text-[#525252] border-black/[0.1]'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isDbConnected
                    ? 'bg-emerald-500 animate-pulse'
                    : isLoadingAdminData
                    ? 'bg-amber-400 animate-pulse'
                    : 'bg-[#A3A3A3]'
                }`}
              />
              <span className="hidden md:inline">
                {isDbConnected ? 'MySQL: Онлайн' : isLoadingAdminData ? 'MySQL: подключение…' : 'MySQL: нет связи'}
              </span>
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={() => openCreateFromLead()}
            className="px-3 sm:px-4 py-1.5 sm:py-2 rounded-full bg-[#0A0A0A] hover:bg-[#262626] text-white text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer"
          >
            <span className="sm:hidden">+ Клиент</span>
            <span className="hidden sm:inline">+ Создать клиента</span>
          </button>
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Выйти"
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-full bg-white hover:bg-[#F5F5F5] text-[#525252] hover:text-black border border-black/[0.1] text-xs font-medium whitespace-nowrap transition-colors cursor-pointer"
          >
            <Logout2Icon size={14} />
            <span className="hidden sm:inline">Выйти</span>
          </button>
        </div>
      </header>

      {actionNotice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-[60] max-w-[calc(100vw-2.5rem)] flex items-center gap-2 px-4 py-3 rounded-[16px] bg-[#0A0A0A] text-white text-xs font-medium shadow-[0_20px_50px_-20px_rgba(0,0,0,0.5)]"
        >
          <CheckCircleIcon size={15} className="text-[#6BFF91] shrink-0" />
          <span>{actionNotice}</span>
        </div>
      )}

      {/* Main Layout */}
      <div className="flex-1 flex flex-col lg:flex-row min-w-0">
        {/* Sidebar */}
        <aside className="w-full lg:w-[264px] bg-white border-b lg:border-b-0 lg:border-r border-black/[0.08] p-3 sm:p-4 shrink-0 lg:sticky lg:top-[57px] lg:self-start lg:h-[calc(100vh-57px)] lg:overflow-y-auto">
          <div className="hidden lg:block px-2 pb-3 font-mono text-[10px] tracking-[0.11em] text-[#737373]">РАЗДЕЛЫ ПАНЕЛИ</div>
          <nav aria-label="Разделы мастер-панели" className="flex flex-wrap lg:flex-col gap-1.5">
            {navItems.map((item) => {
              const active = isNavActive(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => {
                    setConfiguringClient(null);
                    setActiveTab(item.id);
                  }}
                  className={`group shrink-0 lg:w-full min-h-[40px] lg:min-h-[44px] whitespace-nowrap flex items-center justify-between gap-2 px-2.5 py-1.5 lg:px-3 lg:py-2 rounded-[12px] text-[12.5px] lg:text-[13px] transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0A0A0A] text-white font-semibold'
                      : 'text-[#404040] hover:text-black hover:bg-[#F5F5F5] font-medium'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <span
                      className={`w-7 h-7 rounded-[8px] flex items-center justify-center shrink-0 ${
                        active ? 'bg-white/10 text-[#6BFF91]' : 'bg-[#F5F5F5] text-black border border-black/[0.06] group-hover:bg-white'
                      }`}
                    >
                      {item.icon}
                    </span>
                    <span>{item.label}</span>
                  </span>
                  {item.count !== undefined && (
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full font-mono font-semibold tabular-nums ${
                        active ? 'bg-[#D8E738] text-black' : 'bg-[#EBEBEB] text-black'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Content Area */}
        <div className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6 min-w-0">
          {dataError && (
            <div role="alert" className="mb-6 rounded-2xl border border-rose-300 bg-rose-50 p-5 text-xs text-rose-800 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="font-semibold text-sm text-rose-700">База данных MySQL: Нет связи с сервером</div>
                  <p className="text-[#404040]">{dataError}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void loadAdminData()}
                  className="px-3.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-300 font-medium cursor-pointer shrink-0"
                >
                  Проверить снова
                </button>
              </div>
              {dbDiag?.hint && (
                <div className="text-amber-800 bg-amber-50 p-2.5 rounded-lg border border-amber-300 text-[11px]">
                  💡 {dbDiag.hint}
                </div>
              )}
            </div>
          )}

          {/* EMBEDDED CLIENT BOT & TELEPHONY CONFIGURATOR (#admin ONLY) */}
          {configuringClient ? (
            <div className="space-y-5">
              <div className="p-4 sm:p-5 rounded-2xl bg-white border border-black/[0.08] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => setConfiguringClient(null)}
                    className="inline-flex items-center gap-1.5 text-xs text-[#737373] hover:text-black mb-1 cursor-pointer"
                  >
                    <ArrowLeftIcon size={14} />
                    <span>Назад к списку клиентов</span>
                  </button>
                  <h2 className="text-lg font-bold text-black">
                    Настройка под ключ: {configuringClient.companyName}
                  </h2>
                  <div className="text-xs text-[#737373] font-mono">
                    {configuringClient.unp ? `УНП ${configuringClient.unp} • ` : ''}
                    {configuringClient.email}
                    {configuringClient.phone ? ` • ${configuringClient.phone}` : ''} • SIP Reg ID:{' '}
                    <span className="text-emerald-700">{clientAgent.sipRegistrationId || 'ещё не привязан'}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfigSubTab('tester')}
                    className="px-4 py-2 rounded-full bg-[#F5F5F5] hover:bg-[#EBEBEB] text-black text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RadioIcon size={15} className="text-emerald-600" />
                    <span>Проверить голосом</span>
                  </button>
                  <button
                    type="button"
                    disabled={isSyncingSipLine}
                    onClick={() => void handlePublishVoiceSipLine()}
                    className="px-5 py-2.5 rounded-full bg-[#0A0A0A] hover:bg-[#262626] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <BotIcon size={16} />
                    <span>{isSyncingSipLine ? 'Синхронизация SIP…' : 'Подключить SIP-линию (Yandex Realtime)'}</span>
                  </button>
                </div>
              </div>

              {/* Sub-navigation */}
              <div className="flex flex-wrap items-center gap-2">
                {[
                  { id: 'agent' as const, label: '1. Сценарий, прайс и часы работы' },
                  { id: 'phone' as const, label: '2. Телефония, SIP и переадресация' },
                  { id: 'integrations' as const, label: '3. Telegram, YCLIENTS и CRM' },
                  { id: 'tester' as const, label: '4. Живой тест диалога' },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setConfigSubTab(t.id)}
                    className={`px-4 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                      configSubTab === t.id
                        ? 'bg-[#0A0A0A] text-white'
                        : 'bg-white text-[#404040] hover:bg-[#F5F5F5] border border-black/[0.1]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {/* Light Surface Container reusing existing polished configurator components */}
              <div className="rounded-[24px] bg-white text-black p-4 sm:p-6 lg:p-8 border border-black/[0.08]">
                {isLoadingWorkspace ? (
                  <div className="py-16 text-center text-sm text-zinc-500">
                    Загрузка конфигурации клиента из MySQL…
                  </div>
                ) : configSubTab === 'agent' ? (
                  <SimpleAgentTab
                    agent={clientAgent}
                    onSaveAgent={handleSaveConfiguredAgent}
                    onOpenVoiceTest={() => setConfigSubTab('tester')}
                  />
                ) : configSubTab === 'phone' ? (
                  <PhoneTab
                    agent={clientAgent}
                    onSaveAgent={handleSaveConfiguredAgent}
                    sipSettings={clientSip}
                    onSaveSip={async (nextSip) => {
                      await ispAdminSaveClientWorkspace(adminToken, configuringClient.id, { sipSettings: nextSip });
                      setClientSip(nextSip);
                      showToast('Настройки телефонии и перевода клиента сохранены');
                    }}
                    numberRentalMode="own_sip"
                  />
                ) : configSubTab === 'integrations' ? (
                  <LeadsTab
                    callLogs={clientCalls}
                    agent={clientAgent}
                    onSaveAgent={handleSaveConfiguredAgent}
                    telegramSettings={clientTg}
                    onSaveTelegram={async (nextTg) => {
                      await ispAdminSaveClientWorkspace(adminToken, configuringClient.id, { telegramSettings: nextTg });
                      setClientTg(nextTg);
                      showToast('Telegram-уведомления клиента сохранены');
                    }}
                    webhookSettings={clientWh}
                    onSaveWebhook={async (nextWh) => {
                      await ispAdminSaveClientWorkspace(adminToken, configuringClient.id, { webhookSettings: nextWh });
                      setClientWh(nextWh);
                      showToast('CRM-вебхук клиента сохранён');
                    }}
                    allowIntegrationSettings={true}
                    defaultOpenIntegrations={true}
                  />
                ) : (
                  <LiveBotTester agent={clientAgent} />
                )}
              </div>
            </div>
          ) : (
            <>
              {/* TAB 1: OVERVIEW */}
              {activeTab === 'overview' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="p-5 rounded-2xl bg-white border border-black/[0.08] ">
                      <div className="flex items-center justify-between text-xs text-[#737373] mb-2">
                        <span>Выручка платформы</span>
                        <WalletIcon size={18} className="text-emerald-600" />
                      </div>
                      <div className="text-2xl font-bold text-black tracking-tight">
                        {totalRevenueByn.toFixed(2)} BYN
                      </div>
                      <div className="text-[11px] text-emerald-600 font-medium mt-1">
                        ↑ Постоплата bePaid / ЕРИП
                      </div>
                    </div>

                    <div className="p-5 rounded-2xl bg-white border border-black/[0.08] ">
                      <div className="flex items-center justify-between text-xs text-[#737373] mb-2">
                        <span>Выговорено минут</span>
                        <TelephonyIcon size={18} className="text-blue-600" />
                      </div>
                      <div className="text-2xl font-bold text-black tracking-tight">
                        {totalMinutesSpent.toFixed(1)} мин
                      </div>
                      <div className="text-[11px] text-[#737373] mt-1">
                        Единый тариф: 0.65 BYN/мин
                      </div>
                    </div>

                    <div className="p-5 rounded-2xl bg-white border border-black/[0.08] ">
                      <div className="flex items-center justify-between text-xs text-[#737373] mb-2">
                        <span>Компаний на линии</span>
                        <UsersIcon size={18} className="text-indigo-600" />
                      </div>
                      <div className="text-2xl font-bold text-black tracking-tight">
                        {totalActiveClients} из {clients.length}
                      </div>
                      <div className="text-[11px] text-indigo-600 font-medium mt-1">
                        Лимит безопасности: 100 BYN
                      </div>
                    </div>

                    <div className="p-5 rounded-2xl bg-white border border-black/[0.08] ">
                      <div className="flex items-center justify-between text-xs text-[#737373] mb-2">
                        <span>Обработано звонков</span>
                        <ShieldCheckIcon size={18} className="text-amber-600" />
                      </div>
                      <div className="text-2xl font-bold text-black tracking-tight">
                        {telephonyLogs.length}
                      </div>
                      <div className="text-[11px] text-amber-600 font-medium mt-1">
                        {telephonyLogs.filter((l) => l.status === 'amd_filtered').length} автоответчиков отсечено
                      </div>
                    </div>
                  </div>

                  {/* Incoming Lead Requests from Landing */}
                  {leadRequests.length > 0 && (
                    <div className="p-5 rounded-2xl bg-white border border-emerald-600/25  space-y-3">
                      <div className="flex items-center justify-between">
                        <h2 className="text-sm font-bold text-black">
                          🔥 Новые заявки с сайта на подключение под ключ ({leadRequests.length})
                        </h2>
                      </div>
                      <div className="divide-y divide-black/[0.06]">
                        {leadRequests.slice(0, 5).map((lr) => (
                          <div key={lr.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                            <div>
                              <div className="font-semibold text-black">
                                {lr.contactName}{' '}
                                <span className="text-emerald-700 font-normal">• {lr.businessSphere}</span>
                              </div>
                              <div className="text-[#737373] font-mono text-[11px] mt-0.5">
                                {lr.ownerPhone} {lr.unp ? `• УНП ${lr.unp}` : ''} • {lr.createdAt}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => openCreateFromLead(lr)}
                              className="px-3.5 py-1.5 rounded-full bg-[#0A0A0A] hover:bg-[#262626] text-white font-semibold text-xs cursor-pointer shrink-0 self-start sm:self-auto"
                            >
                              Создать аккаунт →
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Infrastructure Status */}
                  <div className="p-5 rounded-2xl bg-white border border-black/[0.08]  space-y-4">
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-bold text-black">Статус инфраструктуры Беларуси</h2>
                      <span
                        className={`text-[11px] px-2 py-0.5 rounded-full font-medium border ${
                          isDbConnected
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-600/25'
                            : isLoadingAdminData
                            ? 'bg-amber-50 text-amber-700 border-amber-300'
                            : 'bg-rose-50 text-rose-700 border-rose-300'
                        }`}
                      >
                        {isDbConnected
                          ? 'БД подключена (онлайн)'
                          : isLoadingAdminData
                          ? 'Подключение к БД…'
                          : 'Нет связи с БД /api/db'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                      <div className="p-3 rounded-xl bg-[#F5F5F5] border border-black/[0.08] flex items-center justify-between">
                        <div>
                          <div className="font-semibold text-[#262626]">bePaid РБ (ЕРИП / Карты)</div>
                          <div className="text-[11px] text-[#737373]">Оплата в 1 клик из SMS</div>
                        </div>
                        <span className={`w-2.5 h-2.5 rounded-full ${isDbConnected ? 'bg-emerald-500' : 'bg-amber-400'}`} />
                      </div>

                      <div className="p-3 rounded-xl bg-[#F5F5F5] border border-black/[0.08] flex items-center justify-between">
                        <div>
                          <div className="font-semibold text-[#262626]">МТС SIP (sip.mts.by)</div>
                          <div className="text-[11px] text-[#737373]">Перехват *61* / SIP</div>
                        </div>
                        <span className={`w-2.5 h-2.5 rounded-full ${isDbConnected ? 'bg-emerald-500' : 'bg-amber-400'}`} />
                      </div>

                      <div className="p-3 rounded-xl bg-[#F5F5F5] border border-black/[0.08] flex items-center justify-between">
                        <div>
                          <div className="font-semibold text-[#262626]">А1 SIP (sip.a1.by)</div>
                          <div className="text-[11px] text-[#737373]">ВАТС / выделенные DID</div>
                        </div>
                        <span className={`w-2.5 h-2.5 rounded-full ${isDbConnected ? 'bg-emerald-500' : 'bg-amber-400'}`} />
                      </div>

                      <div className="p-3 rounded-xl bg-[#F5F5F5] border border-black/[0.08] flex items-center justify-between">
                        <div>
                          <div className="font-semibold text-[#262626]">ISPmanager MySQL (hoster.by)</div>
                          <div className="text-[11px] text-[#737373]">
                            {isDbConnected ? 'Подключение активно' : isLoadingAdminData ? 'Подключение…' : 'Нет подключения'}
                          </div>
                        </div>
                        <span
                          className={`w-2.5 h-2.5 rounded-full ${
                            isDbConnected ? 'bg-emerald-500' : isLoadingAdminData ? 'bg-amber-400 animate-pulse' : 'bg-rose-500'
                          }`}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: CLIENTS */}
              {activeTab === 'clients' && (
                <div className="space-y-5">
                  {leadRequests.filter((lr) => lr.status !== 'converted').length > 0 && (
                    <div className="p-4 rounded-2xl bg-white border border-emerald-600/25  space-y-2.5">
                      <div className="text-xs font-bold text-emerald-700 uppercase tracking-wider">
                        🔥 Входящие заявки с сайта ({leadRequests.filter((lr) => lr.status !== 'converted').length})
                      </div>
                      <div className="divide-y divide-black/[0.06]">
                        {leadRequests
                          .filter((lr) => lr.status !== 'converted')
                          .slice(0, 5)
                          .map((lr) => (
                            <div
                              key={lr.id}
                              className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                            >
                              <div>
                                <span className="font-semibold text-black">{lr.contactName}</span>{' '}
                                <span className="text-emerald-700">• {lr.businessSphere}</span>
                                <div className="text-[#737373] font-mono text-[11px]">
                                  {lr.ownerPhone} {lr.unp ? `• УНП ${lr.unp}` : ''} • {lr.createdAt}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => openCreateFromLead(lr)}
                                className="px-3.5 py-1.5 rounded-full bg-[#0A0A0A] hover:bg-[#262626] text-white font-semibold text-xs cursor-pointer shrink-0 self-start sm:self-auto"
                              >
                                Создать аккаунт →
                              </button>
                            </div>
                          ))}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base font-bold text-black">Управление клиентами под ключ</h2>
                      <p className="text-xs text-[#737373]">
                        Единый тариф 0.65 BYN/мин • Порог безопасности 100 BYN • Настройка сценария и телефонии
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
                      <div className="w-full sm:w-64 relative">
                        <MagnifierIcon size={16} className="text-[#737373] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          placeholder="Поиск по компании, УНП, тел..."
                          value={clientSearch}
                          onChange={(e) => setClientSearch(e.target.value)}
                          className="w-full bg-white border border-black/[0.08] rounded-xl pl-9 pr-3 py-2 text-xs text-black placeholder-[#8C8C8C] focus:outline-none focus:border-black"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => openCreateFromLead()}
                        className="px-4 py-2 rounded-xl bg-[#0A0A0A] hover:bg-[#262626] text-white font-semibold text-xs cursor-pointer shrink-0"
                      >
                        + Создать клиента
                      </button>
                    </div>
                  </div>

                  <div className="bg-white border border-black/[0.08] rounded-2xl overflow-hidden ">
                    <div className="overflow-x-auto voxi-scroll" role="region" tabIndex={0} aria-label="Таблица данных, прокручивается по горизонтали">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#F5F5F5] text-[#737373] font-semibold border-b border-black/[0.08] uppercase tracking-wider text-[10px]">
                          <tr>
                            <th className="px-3 xl:px-4 py-3">Организация / УНП</th>
                            <th className="px-3 xl:px-4 py-3">Контакты (для SMS)</th>
                            <th className="px-3 xl:px-4 py-3">Счёт / Лимит 100 BYN</th>
                            <th className="px-3 xl:px-4 py-3">Линия</th>
                            <th className="px-3 xl:px-4 py-3">Статус</th>
                            <th className="px-3 xl:px-4 py-3 text-right">Настройка под ключ</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-black/[0.06]">
                          {filteredClients.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="px-4 py-8 text-center text-[#737373]">
                                Клиенты не найдены. Нажмите «+ Создать клиента», чтобы подключить компанию под ключ.
                              </td>
                            </tr>
                          ) : (
                            filteredClients.map((client) => (
                              <tr key={client.id} className="hover:bg-black/[0.03] transition-colors">
                                <td className="px-3 xl:px-4 py-3.5">
                                  <div className="font-semibold text-black">{client.companyName}</div>
                                  <div className="text-[11px] text-[#737373]">
                                    {client.unp ? (
                                      <>
                                        УНП: <span className="font-mono text-[#404040]">{client.unp}</span> •{' '}
                                      </>
                                    ) : null}
                                    {client.businessSphere || client.city}
                                  </div>
                                </td>
                                <td className="px-3 xl:px-4 py-3.5">
                                  <div className="text-[#262626] whitespace-nowrap">{client.email}</div>
                                  <div className="text-[11px] text-[#737373] font-mono whitespace-nowrap">{client.phone}</div>
                                </td>
                                <td className="px-3 xl:px-4 py-3.5 whitespace-nowrap">
                                  <div className="font-bold text-black text-sm font-mono">
                                    {(client.unpaidDebtByn ?? 0).toFixed(2)} / 100 BYN
                                  </div>
                                  <div className="text-[10px] text-[#737373]">
                                    0.65 BYN/мин • Наговорено: {client.spentMinutesTotal.toFixed(1)} мин
                                  </div>
                                </td>
                                <td className="px-3 xl:px-4 py-3.5 whitespace-nowrap">
                                  <span className="inline-flex items-center gap-1 uppercase font-semibold text-[11px] text-[#404040]">
                                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                                    {client.sipProvider}
                                  </span>
                                  {client.assignedDid && (
                                    <div className="text-[10px] font-mono text-blue-600 mt-0.5">{client.assignedDid}</div>
                                  )}
                                </td>
                                <td className="px-3 xl:px-4 py-3.5 whitespace-nowrap">
                                  <button
                                    type="button"
                                    onClick={() => handleToggleClientActive(client.id)}
                                    className={`px-2.5 py-1 rounded-full text-[10px] font-semibold cursor-pointer transition-colors ${
                                      client.isActive
                                        ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                        : 'bg-[#F5F5F5] text-[#737373] hover:bg-[#EBEBEB]'
                                    }`}
                                  >
                                    {client.isActive ? 'Активен' : 'Пауза'}
                                  </button>
                                </td>
                                <td className="px-3 xl:px-4 py-3.5 text-right">
                                  <div className="flex flex-wrap xl:flex-nowrap items-center gap-1.5 justify-end">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSelectedClientForSip(client);
                                        setSipFormDid(client.assignedDid || '+375 (44) 500-10-01');
                                        setSipFormServer(client.sipServer || 'sip.a1.by:5060');
                                        setSipFormLogin(client.sipLogin || '');
                                        setSipFormPassword('');
                                        setSipFormRegId(client.sipRegistrationId || '');
                                      }}
                                      className="px-2.5 py-1.5 rounded-lg bg-[#F5F5F5] hover:bg-[#EBEBEB] text-blue-700 border border-black/[0.1] font-medium text-xs whitespace-nowrap transition-colors cursor-pointer"
                                    >
                                      Линия А1
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void handleOpenClientConfigurator(client)}
                                      className="px-3 py-1.5 rounded-lg bg-[#0A0A0A] hover:bg-[#262626] text-white font-semibold text-xs whitespace-nowrap transition-colors cursor-pointer"
                                    >
                                      Настроить бота
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: BILLING & LEGAL */}
              {activeTab === 'billing' && (
                <div className="space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base font-bold text-black">Ежемесячные счета (Постоплата) и Акты РБ</h2>
                      <p className="text-xs text-[#737373]">
                        Закрытие 1-го числа в 00:05 + SMS со ссылкой оплаты • 7 дней на оплату • Авто-пауза при 100 BYN
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleCloseMonth}
                      className="px-4 py-2 rounded-xl bg-[#0A0A0A] hover:bg-[#262626] text-white font-medium text-xs transition-colors cursor-pointer self-start sm:self-auto shrink-0"
                    >
                      Закрыть прошлый месяц / Проверить просрочку
                    </button>
                  </div>

                  <div className="bg-white border border-black/[0.08] rounded-2xl overflow-hidden ">
                    <div className="px-4 py-3 border-b border-black/[0.08]">
                      <h3 className="text-xs font-bold text-black uppercase tracking-wider">
                        Счета по месяцам ({monthlyInvoices.length})
                      </h3>
                    </div>
                    <div className="overflow-x-auto voxi-scroll" role="region" tabIndex={0} aria-label="Таблица данных, прокручивается по горизонтали">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#F5F5F5] text-[#737373] font-semibold border-b border-black/[0.08] uppercase tracking-wider text-[10px]">
                          <tr>
                            <th className="px-4 py-3">Клиент / Счёт</th>
                            <th className="px-4 py-3">Период</th>
                            <th className="px-4 py-3">Минуты × 0.65 BYN</th>
                            <th className="px-4 py-3">К оплате</th>
                            <th className="px-4 py-3">Срок оплаты</th>
                            <th className="px-4 py-3">Статус</th>
                            <th className="px-4 py-3 text-right">Действия</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-black/[0.06]">
                          {monthlyInvoices.length === 0 ? (
                            <tr>
                              <td colSpan={7} className="px-4 py-6 text-center text-[#737373]">
                                Ежемесячных счетов пока нет
                              </td>
                            </tr>
                          ) : (
                            monthlyInvoices.map((inv) => (
                              <tr key={inv.id} className="hover:bg-black/[0.03] transition-colors">
                                <td className="px-4 py-3.5">
                                  <div className="font-semibold text-black">{inv.companyName}</div>
                                  <div className="text-[11px] text-[#737373] font-mono">{inv.invoiceNumber}</div>
                                </td>
                                <td className="px-4 py-3.5 font-mono text-[#262626]">{inv.periodYm}</td>
                                <td className="px-4 py-3.5 text-[#404040] font-mono text-[11px]">
                                  <div>
                                    {inv.billableMinutes.toFixed(1)} мин × {(inv.ratePerMinute || 0.65).toFixed(2)} BYN
                                  </div>
                                  {inv.subscriptionFeeByn > 0 && (
                                    <div className="text-[10px] text-[#737373] font-sans">
                                      + абонплата {inv.subscriptionFeeByn.toFixed(2)} BYN
                                    </div>
                                  )}
                                </td>
                                <td className="px-4 py-3.5 font-bold text-black font-mono">
                                  {inv.remainingDueByn.toFixed(2)} BYN
                                </td>
                                <td className="px-4 py-3.5 text-[#737373] text-[11px]">
                                  {inv.dueDate || 'Конец месяца'}
                                </td>
                                <td className="px-4 py-3.5">
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                      inv.status === 'paid'
                                        ? 'bg-emerald-50 text-emerald-700'
                                        : inv.status === 'overdue'
                                        ? 'bg-rose-50 text-rose-700'
                                        : inv.status === 'issued'
                                        ? 'bg-amber-50 text-amber-700'
                                        : 'bg-blue-50 text-blue-700'
                                    }`}
                                  >
                                    {inv.status === 'paid' && 'Оплачен'}
                                    {inv.status === 'overdue' && 'Просрочен'}
                                    {inv.status === 'issued' && 'Выставлен'}
                                    {inv.status === 'open' && 'Открыт'}
                                  </span>
                                </td>
                                <td className="px-4 py-3.5 text-right">
                                  <div className="inline-flex items-center gap-1.5 justify-end">
                                    {inv.totalAmountByn > 0 && (
                                      <button
                                        type="button"
                                        onClick={() => handleOpenInvoiceAct(inv)}
                                        className="px-2.5 py-1 rounded-lg bg-[#F5F5F5] hover:bg-[#EBEBEB] text-blue-700 text-[11px] font-medium transition-colors cursor-pointer inline-flex items-center gap-1"
                                      >
                                        <DocumentTextIcon size={13} />
                                        <span>Акт (PDF)</span>
                                      </button>
                                    )}
                                    {inv.status !== 'paid' && (
                                      <button
                                        type="button"
                                        onClick={() => handleMarkInvoicePaid(inv.id)}
                                        className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-medium transition-colors cursor-pointer"
                                      >
                                        Отметить оплаченным
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Transactions & Completion Acts */}
                  <div className="bg-white border border-black/[0.08] rounded-2xl overflow-hidden ">
                    <div className="overflow-x-auto voxi-scroll" role="region" tabIndex={0} aria-label="Таблица данных, прокручивается по горизонтали">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#F5F5F5] text-[#737373] font-semibold border-b border-black/[0.08] uppercase tracking-wider text-[10px]">
                          <tr>
                            <th className="px-4 py-3">Организация</th>
                            <th className="px-4 py-3">Сумма (BYN)</th>
                            <th className="px-4 py-3">Минут</th>
                            <th className="px-4 py-3">Метод оплаты</th>
                            <th className="px-4 py-3">Счёт / чек</th>
                            <th className="px-4 py-3">Дата</th>
                            <th className="px-4 py-3 text-right">Первичный акт</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-black/[0.06]">
                          {transactions.map((tx) => (
                            <tr key={tx.id} className="hover:bg-black/[0.03] transition-colors">
                              <td className="px-4 py-3.5">
                                <div className="font-semibold text-black">{tx.clientName}</div>
                                {tx.unp && <div className="text-[11px] text-[#737373] font-mono">УНП: {tx.unp}</div>}
                              </td>
                              <td className="px-4 py-3.5 font-bold text-black text-sm">
                                {tx.amountByn.toFixed(2)} BYN
                              </td>
                              <td className="px-4 py-3.5 text-[#404040]">{tx.minutesAdded} мин</td>
                              <td className="px-4 py-3.5">
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#F5F5F5] text-[#404040]">
                                  {tx.paymentMethod === 'bepaid_card' && 'Карта (bePaid)'}
                                  {tx.paymentMethod === 'erip' && 'ЕРИП (bePaid)'}
                                  {tx.paymentMethod === 'bank_transfer_act' && 'Безнал (р/с)'}
                                </span>
                              </td>
                              <td className="px-4 py-3.5 font-mono text-[#737373] text-[11px]">{tx.invoiceNumber}</td>
                              <td className="px-4 py-3.5 text-[#737373] text-[11px]">{tx.createdAt}</td>
                              <td className="px-4 py-3.5 text-right">
                                <button
                                  type="button"
                                  onClick={() => handleOpenCompletionAct(tx)}
                                  className="px-2.5 py-1.5 rounded-lg bg-[#F5F5F5] hover:bg-[#EBEBEB] text-blue-600 text-xs font-medium transition-colors cursor-pointer flex items-center gap-1.5 ml-auto"
                                >
                                  <DocumentTextIcon size={14} />
                                  <span>Акт (PDF)</span>
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 4: TELEPHONY */}
              {activeTab === 'telephony' && (
                <div className="space-y-5">
                  <div>
                    <h2 className="text-base font-bold text-black">Мониторинг телефонии и качества диалогов</h2>
                    <p className="text-xs text-[#737373]">
                      Поток перехваченных звонков • Лимит 5 мин на вызов • Антиспам до 5 состоявшихся звонков/час с одного номера
                    </p>
                  </div>

                  <div className="bg-white border border-black/[0.08] rounded-2xl overflow-hidden  divide-y divide-black/[0.06]">
                    {telephonyLogs.map((log) => (
                      <div key={log.id} className="p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-black text-sm">{log.companyName}</span>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-50 text-blue-700">
                              {log.assistantVoice === 'anna' ? 'Голос: Анна' : 'Голос: Максим'}
                            </span>
                            <span className="text-[#737373] text-[11px] font-mono">{log.timestamp}</span>
                          </div>
                          <div className="text-[#404040]">
                            Звонок от: <span className="font-semibold text-black">{log.callerPhone}</span> • Транк: {log.sipTrunk} • Длительность: {log.durationSeconds} сек
                          </div>
                          <p className="text-[#737373] text-xs bg-[#F5F5F5] p-2.5 rounded-xl border border-black/[0.08] mt-2">
                            «{log.transcriptSnippet}»
                          </p>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="font-bold text-black text-sm">
                            {log.costByn > 0
                              ? `+${log.costByn.toFixed(2)} BYN`
                              : log.status === 'amd_filtered'
                              ? '0.00 BYN (AMD)'
                              : '0.00 BYN (бесплатно)'}
                          </div>
                          <span className="inline-block mt-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700">
                            {log.status === 'lead_captured' && 'Заявка зафиксирована'}
                            {log.status === 'transferred' && 'Перевод на менеджера'}
                            {log.status === 'amd_filtered' && 'AMD: робот отсечен'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* TAB 5: SETTINGS */}
              {activeTab === 'settings' && (
                <div className="max-w-2xl space-y-6">
                  <div>
                    <h2 className="text-base font-bold text-black">Глобальные условия платформы Voxi.by</h2>
                    <p className="text-xs text-[#737373]">
                      Единые фиксированные условия постоплаты и защиты для всех клиентов
                    </p>
                  </div>

                  <div className="p-5 rounded-2xl bg-white border border-black/[0.08] space-y-3  text-xs text-[#404040]">
                    <h3 className="font-semibold text-sm text-black">Фиксированные правила биллинга и безопасности</h3>
                    <ul className="space-y-1.5">
                      <li>• Настройка под ключ и ежемесячная абонплата: <strong>0.00 BYN</strong></li>
                      <li>• Единая ставка перехвата: <strong>0.65 BYN / мин</strong> (посекундная тарификация, без НДС)</li>
                      <li>• Защитный порог постоплаты: <strong>100.00 BYN</strong> (авто-пауза + SMS со ссылкой оплаты в 1 клик)</li>
                      <li>• Потолок длительности одного диалога (Yandex Realtime API): <strong>5 минут (300 сек)</strong></li>
                      <li>• Антиспам: не более <strong>5 состоявшихся звонков в час</strong> с одного телефонного номера</li>
                      <li>• Оператор: <strong>ИП Беляков Кирилл Олегович (УНП 193991846)</strong></li>
                    </ul>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Modal 1: A1 Virtual PBX Line Assignment */}
      {selectedClientForSip && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Настройка линии Виртуальной АТС А1"
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white border border-black/[0.08] rounded-[24px] p-6 max-w-md w-full space-y-4 shadow-[0_28px_70px_-24px_rgba(0,0,0,0.35)]">
            <div className="flex items-center justify-between">
              <h3 className="font-medium text-black text-sm">Привязка номера из Виртуальной АТС А1</h3>
              <button
                type="button"
                onClick={() => setSelectedClientForSip(null)}
                className="text-[#737373] hover:text-black cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="text-xs text-[#404040]">
              Клиент: <span className="font-semibold text-black">{selectedClientForSip.companyName}</span>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[#404040] mb-1">Выделенный номер шлюза (для переадресации *61*):</label>
                <input
                  type="text"
                  value={sipFormDid}
                  onChange={(e) => setSipFormDid(e.target.value)}
                  placeholder="+375 (44) 500-10-01"
                  className="w-full bg-[#F5F5F5] border border-black/[0.08] rounded-xl px-3 py-2 text-xs font-mono text-black"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[#404040] mb-1">SIP-сервер:</label>
                  <input
                    type="text"
                    value={sipFormServer}
                    onChange={(e) => setSipFormServer(e.target.value)}
                    placeholder="sip.a1.by:5060"
                    className="w-full bg-[#F5F5F5] border border-black/[0.08] rounded-xl px-3 py-2 text-xs font-mono text-black"
                  />
                </div>
                <div>
                  <label className="block text-[#404040] mb-1">Логин SIP:</label>
                  <input
                    type="text"
                    value={sipFormLogin}
                    onChange={(e) => setSipFormLogin(e.target.value)}
                    placeholder="user_101"
                    className="w-full bg-[#F5F5F5] border border-black/[0.08] rounded-xl px-3 py-2 text-xs font-mono text-black"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[#404040] mb-1">Пароль SIP:</label>
                  <input
                    type="password"
                    value={sipFormPassword}
                    onChange={(e) => setSipFormPassword(e.target.value)}
                    placeholder="Не менялся"
                    className="w-full bg-[#F5F5F5] border border-black/[0.08] rounded-xl px-3 py-2 text-xs font-mono text-black"
                  />
                </div>
                <div>
                  <label className="block text-[#404040] mb-1">SIP Reg ID (Voximplant):</label>
                  <input
                    type="text"
                    value={sipFormRegId}
                    onChange={(e) => setSipFormRegId(e.target.value)}
                    placeholder="Авто при синхронизации"
                    className="w-full bg-[#F5F5F5] border border-black/[0.08] rounded-xl px-3 py-2 text-xs font-mono text-black"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={handleSaveClientSip}
                className="flex-1 py-2.5 rounded-full bg-[#0A0A0A] hover:bg-[#262626] text-white font-medium text-xs transition-colors cursor-pointer"
              >
                Сохранить линию А1
              </button>
              <button
                type="button"
                onClick={() => setSelectedClientForSip(null)}
                className="px-4 py-2.5 rounded-full bg-[#F5F5F5] text-[#404040] hover:text-black text-xs cursor-pointer"
              >
                Отмена
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 2: Create Turnkey Client (+Mandatory 9-digit UNP, Owner Phone for SMS, Belarus Sphere Search) */}
      {isCreateModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Создание клиента под ключ"
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white border border-black/[0.08] rounded-[24px] p-6 max-w-lg w-full space-y-4 shadow-[0_28px_70px_-24px_rgba(0,0,0,0.35)] max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-wider text-emerald-600">
                  0 BYN/МЕС · 0.65 BYN/МИН · ЛИМИТ 100 BYN
                </div>
                <h3 className="font-bold text-black text-base mt-0.5">
                  {createdCredentials ? 'Клиент создан — передайте доступы' : 'Создать клиента под ключ'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                className="text-[#737373] hover:text-black cursor-pointer p-1"
              >
                ✕
              </button>
            </div>

            {createdCredentials ? (
              <div className="space-y-4 text-xs">
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-600/25 space-y-1.5 text-[#262626] font-mono">
                  <div>Организация: <strong>{createdCredentials.companyName}</strong> (УНП {createdCredentials.unp})</div>
                  <div>Телефон SMS: <strong>{createdCredentials.ownerPhone}</strong></div>
                  <div>Логин (Email): <strong className="text-emerald-700">{createdCredentials.email}</strong></div>
                  <div>Пароль: <strong className="text-emerald-700">{createdCredentials.password}</strong></div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <button
                    type="button"
                    onClick={handleCopyCredentialsMessage}
                    className="flex-1 py-2.5 px-4 rounded-full bg-[#0A0A0A] hover:bg-[#262626] text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <CopyIcon size={15} />
                    <span>Скопировать доступы и код *61*</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const target = clients.find((c) => c.id === createdCredentials.clientId);
                      setIsCreateModalOpen(false);
                      if (target) {
                        void handleOpenClientConfigurator(target);
                      }
                    }}
                    className="py-2.5 px-4 rounded-full bg-[#0A0A0A] hover:bg-[#262626] text-white font-semibold text-xs cursor-pointer"
                  >
                    Настроить бота →
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleCreateClientSubmit} className="space-y-3.5 text-xs">
                {createError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-800">
                    {createError}
                  </div>
                )}

                <div>
                  <label className="block text-[#404040] mb-1 font-medium">Название компании или ИП *</label>
                  <input
                    type="text"
                    required
                    value={newCompanyName}
                    onChange={(e) => setNewCompanyName(e.target.value)}
                    placeholder="ООО «АвтоГрад Минск» или ИП Иванов А.В."
                    className="w-full bg-[#F5F5F5] border border-black/[0.12] rounded-xl px-3.5 py-2.5 text-sm text-black focus:outline-none focus:border-black"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[#404040] mb-1 font-medium">УНП (обязательно 9 цифр) *</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={9}
                      required
                      value={newUnp}
                      onChange={(e) => setNewUnp(e.target.value.replace(/\D+/g, '').slice(0, 9))}
                      placeholder="193991846"
                      className="w-full bg-[#F5F5F5] border border-black/[0.12] rounded-xl px-3.5 py-2.5 text-sm font-mono text-black focus:outline-none focus:border-black"
                    />
                  </div>
                  <div>
                    <label className="block text-[#404040] mb-1 font-medium">Телефон директора (для SMS) *</label>
                    <input
                      type="tel"
                      required
                      value={newOwnerPhone}
                      onChange={(e) => setNewOwnerPhone(e.target.value)}
                      placeholder="+375 29 123-45-67"
                      className="w-full bg-[#F5F5F5] border border-black/[0.12] rounded-xl px-3.5 py-2.5 text-sm font-mono text-black focus:outline-none focus:border-black"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[#404040] mb-1 font-medium">Сфера бизнеса в Беларуси *</label>
                  <BusinessSpherePicker
                    variant="light"
                    value={newSphere}
                    onChange={(val) => setNewSphere(val)}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[#404040] mb-1 font-medium">Email для входа клиента *</label>
                    <input
                      type="email"
                      required
                      value={newEmail}
                      onChange={(e) => setNewEmail(e.target.value)}
                      placeholder="director@company.by"
                      className="w-full bg-[#F5F5F5] border border-black/[0.12] rounded-xl px-3.5 py-2.5 text-sm text-black focus:outline-none focus:border-black"
                    />
                  </div>
                  <div>
                    <label className="block text-[#404040] mb-1 font-medium">Пароль (пусто = авто)</label>
                    <input
                      type="text"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Сгенерируется сам"
                      className="w-full bg-[#F5F5F5] border border-black/[0.12] rounded-xl px-3.5 py-2.5 text-sm font-mono text-black focus:outline-none focus:border-black"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="submit"
                    disabled={isCreatingClient}
                    className="flex-1 py-3 rounded-full bg-[#0A0A0A] hover:bg-[#262626] text-white font-bold text-xs cursor-pointer disabled:opacity-50"
                  >
                    {isCreatingClient ? 'Создаём аккаунт…' : 'Создать аккаунт и получить доступы'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsCreateModalOpen(false)}
                    className="px-4 py-3 rounded-full bg-[#F5F5F5] text-[#404040] hover:text-black text-xs cursor-pointer"
                  >
                    Отмена
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Modal 3: In-Page Printable Completion Act Preview (no popup blockers) */}
      {actPreviewData && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Акт сдачи-приёмки оказанных услуг"
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white text-black rounded-[22px] max-w-2xl w-full shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-black/[0.08] flex items-center justify-between gap-3">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                  ПЕРВИЧНЫЙ УЧЁТНЫЙ ДОКУМЕНТ · МИНФИН РБ № 13
                </div>
                <h3 className="font-bold text-black text-base mt-0.5">
                  Акт сдачи-приёмки оказанных услуг № {actPreviewData.invoiceNumber}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Закрыть акт"
                onClick={() => setActPreviewData(null)}
                className="text-zinc-500 hover:text-black cursor-pointer p-1.5"
              >
                ✕
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs text-zinc-900 leading-relaxed max-h-[65vh] overflow-y-auto">
              <div className="text-center border-b border-zinc-200 pb-3">
                <div className="font-bold uppercase text-sm">
                  АКТ сдачи-приёмки оказанных услуг № {actPreviewData.invoiceNumber}
                </div>
                <div className="text-zinc-500 mt-0.5">
                  г. Минск • Дата составления: {actPreviewData.dateStr} г.
                </div>
              </div>

              <div className="space-y-1.5">
                <p>
                  <strong>Исполнитель:</strong> Индивидуальный предприниматель Беляков Кирилл Олегович, УНП 193991846, 220045, Республика Беларусь, г. Минск, ул. Наполеона Орды, д. 11, кв. 58.
                </p>
                <p>
                  <strong>Заказчик:</strong> {actPreviewData.clientName}
                  {actPreviewData.unp ? `, УНП ${actPreviewData.unp}` : ''}.
                </p>
                <p>
                  <strong>Основание:</strong> Публичный договор (оферта) возмездного оказания услуг Voxi.by ({actPreviewData.periodLabel}).
                </p>
              </div>

              <div className="rounded-xl border border-zinc-300 overflow-hidden">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-zinc-100 border-b border-zinc-300">
                    <tr>
                      <th className="p-2.5 font-semibold">Наименование услуги</th>
                      <th className="p-2.5 text-right font-semibold">Минуты</th>
                      <th className="p-2.5 text-right font-semibold">Тариф</th>
                      <th className="p-2.5 text-right font-semibold">Сумма (BYN)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200">
                    {(actPreviewData.minutes > 0 || !(actPreviewData.subscriptionFeeByn && actPreviewData.subscriptionFeeByn > 0)) && (
                      <tr>
                        <td className="p-2.5">
                          Услуги доступа к облачному ИИ-перехватчику телефонных вызовов Voxi.by ({actPreviewData.periodLabel})
                        </td>
                        <td className="p-2.5 text-right font-mono">{actPreviewData.minutes.toFixed(2)} мин</td>
                        <td className="p-2.5 text-right font-mono">{(actPreviewData.ratePerMinute ?? 0.65).toFixed(2)}</td>
                        <td className="p-2.5 text-right font-mono font-bold">
                          {(
                            actPreviewData.minutesAmountByn ??
                            +(actPreviewData.amountByn - (actPreviewData.subscriptionFeeByn ?? 0)).toFixed(2)
                          ).toFixed(2)}
                        </td>
                      </tr>
                    )}
                    {actPreviewData.subscriptionFeeByn && actPreviewData.subscriptionFeeByn > 0 ? (
                      <tr>
                        <td className="p-2.5">
                          Абонентское обслуживание платформы Voxi.by ({actPreviewData.periodLabel})
                        </td>
                        <td className="p-2.5 text-right font-mono">1 мес</td>
                        <td className="p-2.5 text-right font-mono">{actPreviewData.subscriptionFeeByn.toFixed(2)}</td>
                        <td className="p-2.5 text-right font-mono font-bold">
                          {actPreviewData.subscriptionFeeByn.toFixed(2)}
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>

              <div className="text-right font-bold text-sm">
                Итого оказано услуг: {actPreviewData.amountByn.toFixed(2)} BYN (Без НДС согласно НК РБ)
              </div>

              <p className="text-[11px] text-zinc-600 bg-zinc-100 p-3 rounded-xl">
                Первичный учётный документ составлен единолично в соответствии с постановлением Министерства финансов Республики Беларусь от 12.02.2018 № 13.
              </p>
            </div>

            <div className="px-6 py-4 border-t border-zinc-200 bg-zinc-50 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => handleDownloadAdminAct(actPreviewData)}
                className="px-4 py-2 rounded-full bg-white hover:bg-zinc-200 border border-zinc-300 text-black text-xs font-semibold cursor-pointer"
              >
                Скачать акт (.html)
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handlePrintAdminAct(actPreviewData)}
                  className="px-5 py-2 rounded-full bg-[#0A0A0A] hover:bg-[#262626] text-white text-xs font-semibold cursor-pointer"
                >
                  Печать / Сохранить PDF
                </button>
                <button
                  type="button"
                  onClick={() => setActPreviewData(null)}
                  className="px-4 py-2 rounded-full bg-white border border-zinc-300 text-zinc-600 hover:text-black text-xs font-medium cursor-pointer"
                >
                  Закрыть
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
