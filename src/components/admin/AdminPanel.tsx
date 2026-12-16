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
  ispAdminLogout,
  ispFetchAdminData,
  ispAdminToggleClient,
  ispAdminUpdateClientSip,
  ispAdminCloseMonth,
  ispAdminMarkInvoicePaid,
  ispAdminCreateClient,
  ispAdminGetClientWorkspace,
  ispAdminSaveClientWorkspace,
  ispAdminUpdateLeadStatus,
  ispAdminAddMinutes,
  ispAdminResetClientPassword,
  ispAdminUpdateClientProfile,
} from '../../lib/ispDbClient';
import { AgentConfig, CallLog, PlatformSystemHealth, SipSettings, TelegramSettings, WebhookSettings } from '../../types';
import { DEFAULT_AGENT_CONFIG, DEFAULT_SIP_SETTINGS, DEFAULT_TELEGRAM_SETTINGS, DEFAULT_WEBHOOK_SETTINGS } from '../../lib/mockData';
import { generateSystemPrompt, syncVoiceSipLine } from '../../lib/voiceEngineService';
import { BusinessSpherePicker } from '../BusinessSpherePicker';
import { resolveNicheForSphereLabel } from '../../lib/belarusSpheres';
import { SimpleAgentTab } from '../dashboard/SimpleAgentTab';
import { PhoneTab } from '../dashboard/PhoneTab';
import { LeadsTab } from '../dashboard/LeadsTab';
import { LiveBotTester } from '../dashboard/LiveBotTester';
import { AdminOverviewBento } from './AdminOverviewBento';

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
  const [systemHealth, setSystemHealth] = useState<PlatformSystemHealth | null>(null);
  const [sourceLeadIdForCreate, setSourceLeadIdForCreate] = useState<string | null>(null);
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
  const [clientStatusFilter, setClientStatusFilter] = useState<'all' | 'active' | 'paused'>('all');
  const [telephonyFilter, setTelephonyFilter] = useState<'all' | 'lead_captured' | 'transferred' | 'amd_filtered'>('all');
  const [showTestTelephony, setShowTestTelephony] = useState<boolean>(false);
  const [billingFilter, setBillingFilter] = useState<'all' | 'unpaid' | 'overdue' | 'paid'>('all');
  const [showArchivedLeads, setShowArchivedLeads] = useState<boolean>(false);
  const [isCloseMonthConfirmOpen, setIsCloseMonthConfirmOpen] = useState<boolean>(false);
  const [isClosingMonth, setIsClosingMonth] = useState<boolean>(false);
  const [confirmPayInvoice, setConfirmPayInvoice] = useState<PlatformMonthlyInvoice | null>(null);
  const [isMarkingInvoicePaid, setIsMarkingInvoicePaid] = useState<boolean>(false);
  const globalSearchRef = React.useRef<HTMLInputElement | null>(null);
  const [actionNotice, setActionNotice] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const toastTimerRef = React.useRef<number | null>(null);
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

  // Quick SIP Modal State (А1 / МТС / Белтелеком / life:) / Другая ВАТС)
  const [selectedClientForSip, setSelectedClientForSip] = useState<PlatformClient | null>(null);
  const [sipFormProvider, setSipFormProvider] = useState<'a1' | 'mts' | 'beltelecom' | 'life' | 'other'>('a1');
  const [sipFormDid, setSipFormDid] = useState<string>('+375 (44) 500-10-01');
  const [sipFormServer, setSipFormServer] = useState<string>('sip.a1.by:5060');
  const [sipFormLogin, setSipFormLogin] = useState<string>('');
  const [sipFormPassword, setSipFormPassword] = useState<string>('');
  const [sipFormRegId, setSipFormRegId] = useState<string>('');
  const [isSavingSip, setIsSavingSip] = useState<boolean>(false);

  // Client Profile / Password Reset / Bonus Minutes Modal State
  const [editingClient, setEditingClient] = useState<PlatformClient | null>(null);
  const [editCompanyName, setEditCompanyName] = useState<string>('');
  const [editUnp, setEditUnp] = useState<string>('');
  const [editOwnerPhone, setEditOwnerPhone] = useState<string>('');
  const [editEmail, setEditEmail] = useState<string>('');
  const [editCity, setEditCity] = useState<string>('Минск');
  const [editSphere, setEditSphere] = useState<string>('');
  const [editBillingStatus, setEditBillingStatus] = useState<'active' | 'grace' | 'suspended'>('active');
  const [editRatePerMinute, setEditRatePerMinute] = useState<string>('0.65');
  const [editCreditLimitByn, setEditCreditLimitByn] = useState<string>('100');
  const [editLegalAddress, setEditLegalAddress] = useState<string>('');
  const [editBankIban, setEditBankIban] = useState<string>('');
  const [editBankBic, setEditBankBic] = useState<string>('');
  const [editBankName, setEditBankName] = useState<string>('');
  const [editSignatoryName, setEditSignatoryName] = useState<string>('');
  const [bonusMinutesInput, setBonusMinutesInput] = useState<string>('15');
  const [profileError, setProfileError] = useState<string | null>(null);
  const [isSavingProfile, setIsSavingProfile] = useState<boolean>(false);
  const [isAddingBonus, setIsAddingBonus] = useState<boolean>(false);
  const [isResettingPassword, setIsResettingPassword] = useState<boolean>(false);
  const [resetCredsResult, setResetCredsResult] = useState<{
    companyName: string;
    email: string;
    password: string;
  } | null>(null);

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
    legalAddress?: string;
    bankIban?: string;
    bankBic?: string;
    bankName?: string;
    signatoryName?: string;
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
      if (remote?.authExpired) {
        sessionStorage.removeItem('voxi_admin_auth');
        sessionStorage.removeItem('voxi_admin_token');
        setIsAuthenticated(false);
        setAdminToken('');
        setIsDbConnected(false);
        setDataError(null);
        setPinError('Сессия администратора истекла — введите PIN-код заново');
        return;
      }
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
      setSystemHealth(remote.systemHealth || null);
    } finally {
      setIsLoadingAdminData(false);
    }
  }, [adminToken]);

  useEffect(() => {
    if (!isAuthenticated) return;
    void loadAdminData();
  }, [isAuthenticated, loadAdminData]);

  const showToast = (msg: string, type: 'success' | 'error' = 'success') => {
    setActionNotice({ text: msg, type });
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => setActionNotice(null), type === 'error' ? 5000 : 3500);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        globalSearchRef.current?.focus();
        return;
      }
      if (e.key !== 'Escape') return;
      setSelectedClientForSip(null);
      setIsCreateModalOpen(false);
      setActPreviewData(null);
      setIsCloseMonthConfirmOpen(false);
      setConfirmPayInvoice(null);
      setEditingClient(null);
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
            ? 'Неверный мастер PIN-код администратора'
            : 'Сервер авторизации (/api/db) недоступен'
        );
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = () => {
    const tokenToRevoke = adminToken || sessionStorage.getItem('voxi_admin_token') || '';
    if (tokenToRevoke) {
      void ispAdminLogout(tokenToRevoke);
    }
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
    setSourceLeadIdForCreate(lead?.id || null);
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
        sourceLeadId: sourceLeadIdForCreate || undefined,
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
      setSourceLeadIdForCreate(null);
      await loadAdminData();
      showToast(`Аккаунт «${newCompanyName.trim()}» создан (0.65 BYN/мин, лимит 100 BYN)`);
    } finally {
      setIsCreatingClient(false);
    }
  };

  const handleUpdateLeadRequestStatus = async (
    leadId: string,
    nextStatus: 'in_progress' | 'archived'
  ) => {
    const ok = await ispAdminUpdateLeadStatus(adminToken, leadId, nextStatus);
    if (ok) {
      setLeadRequests((prev) =>
        prev.map((l) => (l.id === leadId ? { ...l, status: nextStatus } : l))
      );
      showToast(nextStatus === 'archived' ? 'Заявка перенесена в архив' : 'Заявка отмечена «В работе»');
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
      `📞 SIP-линия вашей облачной АТС подключена — приём звонков можно ставить на паузу и включать в 1 клик в личном кабинете.`;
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

    const finalAgent: AgentConfig = {
      ...updatedAgent,
      sipRegistrationId: updatedAgent.sipRegistrationId ?? clientAgent.sipRegistrationId,
      systemPrompt: nextPrompt,
    };
    try {
      await ispAdminSaveClientWorkspace(adminToken, configuringClient.id, { agent: finalAgent });
      setClientAgent(finalAgent);
      await loadAdminData();
      showToast('Сценарий и прайс-лист клиента сохранены в MySQL');
    } catch (err: any) {
      showToast(err?.message || 'Ошибка сохранения настроек бота', 'error');
      throw err;
    }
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
        showToast(res.message, 'error');
      }
    } catch (err: any) {
      showToast(err?.message || 'Ошибка синхронизации SIP-линии', 'error');
    } finally {
      setIsSyncingSipLine(false);
    }
  };

  const handleToggleClientActive = async (clientId: string) => {
    const client = clients.find((c) => c.id === clientId);
    if (!client) return;
    const ok = await ispAdminToggleClient(adminToken, clientId, !client.isActive);
    if (!ok) {
      showToast('Не удалось изменить статус клиента', 'error');
      return;
    }
    await loadAdminData();
    showToast(client.isActive ? `Линия «${client.companyName}» поставлена на паузу` : `Линия «${client.companyName}» активирована`);
  };

  const openSipModalForClient = (client: PlatformClient) => {
    const provider = (['a1', 'mts', 'beltelecom', 'life', 'other'].includes(client.sipProvider)
      ? client.sipProvider
      : 'a1') as 'a1' | 'mts' | 'beltelecom' | 'life' | 'other';
    setSelectedClientForSip(client);
    setSipFormProvider(provider);
    setSipFormDid(client.assignedDid || '');
    setSipFormServer(
      client.sipServer ||
        (provider === 'mts'
          ? 'sip.mts.by:5060'
          : provider === 'beltelecom'
          ? 'sip.beltelecom.by:5060'
          : provider === 'life'
          ? 'sip.life.com.by:5060'
          : 'sip.a1.by:5060')
    );
    setSipFormLogin(client.sipLogin || '');
    setSipFormPassword('');
    setSipFormRegId(client.sipRegistrationId || '');
  };

  const handleSaveClientSip = async () => {
    if (!selectedClientForSip || isSavingSip) return;
    setIsSavingSip(true);
    try {
      const res = await ispAdminUpdateClientSip(adminToken, {
        clientId: selectedClientForSip.id,
        assignedDid: sipFormDid.trim(),
        sipProvider: sipFormProvider,
        sipServer: sipFormServer.trim() || 'sip.a1.by:5060',
        sipLogin: sipFormLogin.trim(),
        sipPassword: sipFormPassword.trim(),
        sipRegistrationId: sipFormRegId.trim(),
      });
      if (!res.ok) {
        showToast(res.error || 'Не удалось сохранить настройки SIP-линии', 'error');
        return;
      }
      await loadAdminData();
      showToast(
        sipFormDid.trim()
          ? `SIP-линия (${sipFormDid.trim()}) сохранена для «${selectedClientForSip.companyName}»`
          : `Настройки SIP-линии обновлены для «${selectedClientForSip.companyName}»`
      );
      setSelectedClientForSip(null);
    } finally {
      setIsSavingSip(false);
    }
  };

  const openClientProfileModal = (client: PlatformClient) => {
    setEditingClient(client);
    setEditCompanyName(client.companyName || '');
    setEditUnp(client.unp || '');
    setEditOwnerPhone(client.ownerPhone || client.phone || '+375 ');
    setEditEmail(client.email || '');
    setEditCity(client.city || 'Минск');
    setEditSphere(client.businessSphere || '');
    setEditBillingStatus(client.billingStatus || 'active');
    setEditRatePerMinute(String(client.ratePerMinute ?? 0.65));
    setEditCreditLimitByn(String(client.creditLimitByn ?? 100));
    setEditLegalAddress(client.legalAddress || '');
    setEditBankIban(client.bankIban || '');
    setEditBankBic(client.bankBic || '');
    setEditBankName(client.bankName || '');
    setEditSignatoryName(client.signatoryName || '');
    setBonusMinutesInput('15');
    setProfileError(null);
    setResetCredsResult(null);
  };

  const handleSaveClientProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingClient || isSavingProfile) return;
    setProfileError(null);
    setIsSavingProfile(true);
    try {
      const res = await ispAdminUpdateClientProfile(adminToken, {
        clientId: editingClient.id,
        companyName: editCompanyName.trim(),
        unp: editUnp.replace(/\D+/g, ''),
        legalAddress: editLegalAddress.trim(),
        bankIban: editBankIban.trim().toUpperCase(),
        bankBic: editBankBic.trim().toUpperCase(),
        bankName: editBankName.trim(),
        signatoryName: editSignatoryName.trim(),
        ownerPhone: editOwnerPhone.trim(),
        email: editEmail.trim(),
        city: editCity.trim() || 'Минск',
        businessSphere: editSphere.trim(),
        billingStatus: editBillingStatus,
        ratePerMinute: Number(editRatePerMinute),
        creditLimitByn: Number(editCreditLimitByn),
      });
      if (!res.ok) {
        setProfileError(res.error || 'Не удалось сохранить профиль клиента');
        return;
      }
      await loadAdminData();
      if (configuringClient && configuringClient.id === editingClient.id) {
        setConfiguringClient((prev) =>
          prev
            ? {
                ...prev,
                companyName: editCompanyName.trim(),
                unp: editUnp.replace(/\D+/g, ''),
                email: editEmail.trim(),
                phone: editOwnerPhone.trim(),
                billingStatus: editBillingStatus,
                ratePerMinute: Number(editRatePerMinute) || prev.ratePerMinute,
                creditLimitByn: Number(editCreditLimitByn) || prev.creditLimitByn,
              }
            : null
        );
      }
      showToast(`Профиль «${editCompanyName.trim()}» обновлён`);
      setEditingClient(null);
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleAddBonusMinutes = async () => {
    if (!editingClient || isAddingBonus) return;
    const mins = Number(bonusMinutesInput);
    if (!Number.isFinite(mins) || mins < 1 || mins > 5000) {
      setProfileError('Укажите количество бонусных минут от 1 до 5000');
      return;
    }
    setProfileError(null);
    setIsAddingBonus(true);
    try {
      const res = await ispAdminAddMinutes(adminToken, editingClient.id, mins);
      if (!res.ok) {
        setProfileError('Не удалось начислить бонусные минуты');
        return;
      }
      await loadAdminData();
      setEditingClient((prev) =>
        prev ? { ...prev, balanceMinutes: res.newBalanceMinutes ?? (prev.balanceMinutes + mins) } : null
      );
      showToast(`Начислено +${mins} бонусных мин для «${editingClient.companyName}»`);
    } finally {
      setIsAddingBonus(false);
    }
  };

  const handleResetClientPassword = async () => {
    if (!editingClient || isResettingPassword) return;
    setProfileError(null);
    setIsResettingPassword(true);
    try {
      const res = await ispAdminResetClientPassword(adminToken, editingClient.id);
      if (!res.ok || !res.password) {
        setProfileError(res.error || 'Не удалось сбросить пароль');
        return;
      }
      setResetCredsResult({
        companyName: res.companyName || editingClient.companyName,
        email: res.email || editingClient.email,
        password: res.password,
      });
      showToast('Новый пароль сгенерирован, старые сессии клиента завершены');
    } finally {
      setIsResettingPassword(false);
    }
  };

  const handleCloseMonth = async () => {
    if (isClosingMonth) return;
    setIsClosingMonth(true);
    try {
      const res = await ispAdminCloseMonth(adminToken);
      if (!res.ok) {
        showToast('Ошибка при закрытии расчётного периода', 'error');
        return;
      }
      setIsCloseMonthConfirmOpen(false);
      await loadAdminData();
      showToast(
        `Закрыто счетов: ${res.closedCount ?? 0}, приостановлено за просрочку: ${res.overdueSuspendedCount ?? 0}`
      );
    } finally {
      setIsClosingMonth(false);
    }
  };

  const handleMarkInvoicePaid = async (invoiceId: string) => {
    if (isMarkingInvoicePaid) return;
    setIsMarkingInvoicePaid(true);
    try {
      const ok = await ispAdminMarkInvoicePaid(adminToken, invoiceId);
      if (!ok) {
        showToast('Не удалось отметить счёт оплаченным', 'error');
        return;
      }
      setConfirmPayInvoice(null);
      await loadAdminData();
      showToast('Счёт отмечен как оплаченный, линия клиента активна');
    } finally {
      setIsMarkingInvoicePaid(false);
    }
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
    const safeLegalAddress = esc(act.legalAddress || '');
    const safeBankIban = esc(act.bankIban || '');
    const safeBankBic = esc(act.bankBic || '');
    const safeBankName = esc(act.bankName || '');
    const safeSignatory = esc(act.signatoryName || '');
    const safeInvoice = esc(act.invoiceNumber);
    const safeDate = esc(act.dateStr);
    const safePeriod = esc(act.periodLabel);
    const customerBankDetails = [
      safeBankIban ? `р/с ${safeBankIban}` : '',
      safeBankName,
      safeBankBic ? `БИК ${safeBankBic}` : '',
    ]
      .filter(Boolean)
      .join(', ');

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
    <p><strong>Заказчик:</strong> ${safeClientName}${safeUnp ? `, УНП ${safeUnp}` : ''}${safeLegalAddress ? `, ${safeLegalAddress}` : ''}${customerBankDetails ? `, ${customerBankDetails}` : ''}.</p>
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
        ${safeUnp ? `УНП ${safeUnp}` : 'УНП: _______________'}${safeLegalAddress ? `<br>${safeLegalAddress}` : ''}${customerBankDetails ? `<br>${customerBankDetails}` : ''}${safeSignatory ? `<br>Подписант: ${safeSignatory}` : ''}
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
      legalAddress: matchedClient?.legalAddress || '',
      bankIban: matchedClient?.bankIban || '',
      bankBic: matchedClient?.bankBic || '',
      bankName: matchedClient?.bankName || '',
      signatoryName: matchedClient?.signatoryName || '',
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
      legalAddress: matchedClient?.legalAddress || '',
      bankIban: matchedClient?.bankIban || '',
      bankBic: matchedClient?.bankBic || '',
      bankName: matchedClient?.bankName || '',
      signatoryName: matchedClient?.signatoryName || '',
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

  const filteredClients = clients.filter((c) => {
    const q = clientSearch.trim().toLowerCase();
    const matchesQuery =
      !q ||
      c.companyName.toLowerCase().includes(q) ||
      c.unp.includes(q) ||
      c.name.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      c.phone.includes(q);
    if (!matchesQuery) return false;
    if (clientStatusFilter === 'active') return c.isActive;
    if (clientStatusFilter === 'paused') return !c.isActive;
    return true;
  });

  const isNavActive = (id: typeof activeTab) =>
    id === 'clients' ? activeTab === 'clients' || Boolean(configuringClient) : activeTab === id && !configuringClient;

  const navItems: { id: typeof activeTab; label: string; icon: React.ReactNode; count?: number }[] = [
    { id: 'overview', label: 'Сводка платформы', icon: <DashboardIcon size={17} className="shrink-0" /> },
    { id: 'clients', label: 'Клиенты под ключ', icon: <UsersIcon size={17} className="shrink-0" />, count: clients.length },
    { id: 'billing', label: 'Финансы и акты РБ', icon: <WalletIcon size={17} className="shrink-0" /> },
    { id: 'telephony', label: 'Мониторинг звонков', icon: <TelephonyIcon size={17} className="shrink-0" /> },
    { id: 'settings', label: 'Настройки платформы', icon: <SettingsIcon size={17} className="shrink-0" /> },
  ];

  const ambientCanvasStyle: React.CSSProperties = {
    backgroundColor: '#F4F5FA',
    backgroundImage:
      'radial-gradient(58% 340px at 14% 0%, rgba(248, 224, 214, 0.72), transparent 72%), radial-gradient(64% 380px at 84% 0%, rgba(214, 220, 255, 0.85), transparent 76%)',
  };

  // Master PIN Login Screen (Roomify Aesthetic)
  if (!isAuthenticated) {
    return (
      <div
        style={ambientCanvasStyle}
        className="min-h-screen text-[#14141A] flex items-center justify-center p-4 font-sans selection:bg-[#2F44FF] selection:text-white"
      >
        <div className="w-full max-w-md bg-white border border-[#E6E8F0] rounded-[28px] p-7 sm:p-9 shadow-[0_28px_70px_-30px_rgba(47,68,255,0.22)]">
          <div className="text-center space-y-3 mb-8">
            <div className="flex justify-center">
              <svg viewBox="0 0 32 32" aria-hidden="true" className="w-14 h-14">
                <rect width="32" height="32" rx="10" fill="#14141A" />
                <rect x="6.5" y="14" width="2.4" height="5.2" rx="1.2" fill="#FFFFFF" />
                <rect x="10.5" y="10.5" width="2.4" height="9.8" rx="1.2" fill="#FFFFFF" />
                <path d="M14.8 15.2L18.4 20.9L25.4 10.2" stroke="#6BFF91" strokeWidth="2.75" strokeLinecap="round" strokeLinejoin="round" fill="none" />
              </svg>
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EEF0FF] text-[#2F44FF] font-mono text-[10.5px] font-semibold tracking-[0.08em]">
              MASTER ADMIN · ВХОД ОПЕРАТОРА
            </div>
            <h1 className="font-display text-[26px] font-bold tracking-[-0.03em] text-[#14141A] leading-tight">
              Панель управления Voxi.by
            </h1>
            <p className="text-[13px] text-[#6B7280]">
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
              <label htmlFor="admin-master-pin" className="block text-[12.5px] font-semibold text-[#14141A] mb-1.5">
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
                  className={`w-full bg-[#F7F8FC] focus:bg-white border rounded-[14px] pl-4 pr-20 py-3 text-sm text-[#14141A] placeholder-[#9CA3AF] focus:outline-none transition-colors ${
                    pinError ? 'border-[#FE432A]' : 'border-[#E6E8F0] focus:border-[#2F44FF]'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPin((v) => !v)}
                  aria-pressed={showPin}
                  className="absolute right-2 top-1/2 -translate-y-1/2 px-2.5 py-1 rounded-full text-[11px] font-medium text-[#6B7280] hover:text-[#14141A] hover:bg-[#ECEEF5] cursor-pointer"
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
              className="w-full py-3 rounded-full bg-[#14141A] hover:bg-[#2F44FF] text-white font-semibold text-sm transition-colors cursor-pointer disabled:opacity-50"
            >
              {isLoggingIn ? 'Проверка PIN-кода…' : 'Войти в панель администратора'}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-[#ECEEF5] flex items-center justify-between text-xs text-[#6B7280]">
            <button
              type="button"
              onClick={onExitToLanding}
              className="hover:text-[#14141A] flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <ArrowLeftIcon size={14} />
              Вернуться на сайт
            </button>
            <span className="font-mono text-[11px] text-[#2F44FF] font-semibold">0.65 BYN/мин</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      style={ambientCanvasStyle}
      className="min-h-screen w-full max-w-full overflow-x-clip text-[#14141A] flex flex-col lg:flex-row font-sans selection:bg-[#2F44FF] selection:text-white"
    >
      {/* Left Navigation Sidebar Rail (Roomify Shell) */}
      <aside className="w-full lg:w-[244px] bg-white border-b lg:border-b-0 lg:border-r border-[#E6E8F0] px-3.5 py-3 lg:py-5 flex flex-col justify-between shrink-0 lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto z-20">
        <div className="space-y-4 lg:space-y-6">
          {/* Brand Wordmark */}
          <div className="flex items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-2.5 min-w-0">
              <svg viewBox="0 0 32 32" aria-hidden="true" className="w-7 h-7 shrink-0">
                <rect width="32" height="32" rx="9" fill="#14141A" />
                <rect x="6.5" y="14" width="2.4" height="5.2" rx="1.2" fill="#FFFFFF" />
                <rect x="10.5" y="10.5" width="2.4" height="9.8" rx="1.2" fill="#FFFFFF" />
                <path d="M14.8 15.2L18.4 20.9L25.4 10.2" stroke="#6BFF91" strokeWidth="2.75" strokeLinecap="round" strokeLinejoin="round" fill="none" />
              </svg>
              <span className="font-display text-[19px] font-bold tracking-[-0.04em] leading-none text-[#14141A]">
                voxi<span className="text-[#2F44FF]">.by</span>
              </span>
            </div>
            <span className="px-2 py-0.5 rounded-full text-[9.5px] font-mono font-semibold tracking-[0.06em] bg-[#14141A] text-white whitespace-nowrap">
              MASTER ADMIN
            </span>
          </div>

          {/* Primary Nav Items (Solid Electric-Cobalt Active Pill) */}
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
                    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'auto' });
                  }}
                  className={`group shrink-0 lg:w-full min-h-[40px] lg:min-h-[42px] whitespace-nowrap flex items-center justify-between gap-2 px-3 py-2 rounded-[12px] text-[13px] transition-all cursor-pointer ${
                    active
                      ? 'bg-[#2F44FF] text-white font-semibold shadow-[0_10px_22px_-10px_rgba(47,68,255,0.75)]'
                      : 'text-[#525866] hover:text-[#14141A] hover:bg-[#F4F5FA] font-medium'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <span className={active ? 'text-white' : 'text-[#717684] group-hover:text-[#2F44FF]'}>
                      {item.icon}
                    </span>
                    <span>{item.label}</span>
                  </span>
                  {item.count !== undefined && (
                    <span
                      className={`text-[10.5px] px-2 py-0.5 rounded-full font-mono font-semibold tabular-nums ${
                        active ? 'bg-white/20 text-white' : 'bg-[#F0F2FA] text-[#14141A]'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Pinned Utility Links (Desktop) */}
        <div className="hidden lg:flex flex-col gap-2 pt-5 mt-5 border-t border-[#ECEEF5]">
          <div
            className={`flex items-center justify-between px-3 py-2 rounded-[12px] text-[11.5px] font-semibold border ${
              isDbConnected
                ? 'bg-[#EEF0FF] text-[#2F44FF] border-[#2F44FF]/15'
                : 'bg-[#F7F8FC] text-[#525866] border-[#E6E8F0]'
            }`}
          >
            <span className="flex items-center gap-2">
              <span
                className={`w-2 h-2 rounded-full ${
                  isDbConnected
                    ? 'bg-[#22C55E] animate-pulse'
                    : isLoadingAdminData
                    ? 'bg-amber-400 animate-pulse'
                    : 'bg-rose-500'
                }`}
              />
              <span>
                {isDbConnected ? 'MySQL: Онлайн' : isLoadingAdminData ? 'MySQL: подключение…' : 'MySQL: нет связи'}
              </span>
            </span>
          </div>

          <button
            type="button"
            onClick={onExitToLanding}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[12px] text-[12.5px] font-medium text-[#6B7280] hover:text-[#14141A] hover:bg-[#F4F5FA] transition-colors cursor-pointer"
          >
            <ArrowLeftIcon size={15} />
            <span>Вернуться на сайт</span>
          </button>

          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[12px] text-[12.5px] font-medium text-[#6B7280] hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
          >
            <Logout2Icon size={15} />
            <span>Выйти из панели</span>
          </button>
        </div>
      </aside>

      {/* Right Workspace Column */}
      <div className="flex-1 flex flex-col min-w-0 max-w-full">
        {/* Top Utility Bar (Roomify Search + Operator Profile) */}
        <header className="sticky top-0 z-30 bg-white/75 backdrop-blur-md border-b border-[#E6E8F0]/80 px-4 sm:px-6 lg:px-8 h-[62px] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-1 min-w-0 max-w-md">
            <button
              type="button"
              onClick={onExitToLanding}
              aria-label="Вернуться на главную"
              title="Вернуться на главную"
              className="w-9 h-9 rounded-full bg-white hover:bg-[#F4F5FA] border border-[#E6E8F0] text-[#14141A] flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeftIcon size={15} />
            </button>

            <div className="relative flex-1 min-w-0">
              <MagnifierIcon size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#9CA3AF] pointer-events-none" />
              <input
                ref={globalSearchRef}
                type="search"
                value={clientSearch}
                onChange={(e) => {
                  setClientSearch(e.target.value);
                  if (e.target.value.trim() && activeTab !== 'clients' && !configuringClient) {
                    setActiveTab('clients');
                  }
                }}
                placeholder="Поиск клиентов, УНП…"
                className="w-full bg-white border border-[#E6E8F0] focus:border-[#2F44FF] rounded-full pl-9 pr-12 py-2 text-xs text-[#14141A] placeholder-[#9CA3AF] focus:outline-none transition-colors shadow-[0_2px_8px_rgba(20,20,26,0.03)]"
              />
              <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-md bg-[#F4F5FA] border border-[#E6E8F0] font-mono text-[10px] text-[#717684] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
                ⌘K
              </kbd>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <span
              title={isDbConnected ? 'MySQL: Онлайн' : isLoadingAdminData ? 'MySQL: подключение…' : 'MySQL: нет связи'}
              className={`lg:hidden inline-flex items-center gap-1.5 px-2 py-1.5 rounded-full text-[10.5px] font-semibold border shrink-0 ${
                isDbConnected
                  ? 'bg-[#EEF0FF] text-[#2F44FF] border-[#2F44FF]/20'
                  : 'bg-[#F7F8FC] text-[#525866] border-[#E6E8F0]'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  isDbConnected
                    ? 'bg-[#22C55E] animate-pulse'
                    : isLoadingAdminData
                    ? 'bg-amber-400 animate-pulse'
                    : 'bg-rose-500'
                }`}
              />
              <span className="hidden sm:inline">{isDbConnected ? 'MySQL' : 'БД'}</span>
            </span>

            <button
              type="button"
              onClick={() => openCreateFromLead()}
              className="px-3.5 sm:px-4 py-2 rounded-full bg-[#14141A] hover:bg-[#2F44FF] text-white text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer"
            >
              <span className="sm:hidden">+ Клиент</span>
              <span className="hidden sm:inline">+ Создать клиента</span>
            </button>

            <div className="hidden md:flex items-center gap-2.5 pl-2 border-l border-[#E6E8F0]">
              <span className="w-8 h-8 rounded-full bg-[#2F44FF] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                КБ
              </span>
              <div className="leading-tight">
                <div className="text-[12px] font-semibold text-[#14141A]">Кирилл Беляков</div>
                <div className="text-[10.5px] text-[#717684]">Оператор Voxi.by</div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              aria-label="Выйти"
              className="lg:hidden inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-full bg-white hover:bg-[#F4F5FA] text-[#525866] hover:text-[#14141A] border border-[#E6E8F0] text-xs font-medium whitespace-nowrap transition-colors cursor-pointer"
            >
              <Logout2Icon size={14} />
              <span className="hidden sm:inline">Выйти</span>
            </button>
          </div>
        </header>

        {actionNotice && (
          <div
            role={actionNotice.type === 'error' ? 'alert' : 'status'}
            aria-live="polite"
            className={`fixed bottom-5 right-5 z-[60] max-w-[calc(100vw-2.5rem)] flex items-center gap-2 px-4 py-3 rounded-[16px] text-white text-xs font-medium shadow-[0_20px_50px_-20px_rgba(20,20,26,0.55)] ${
              actionNotice.type === 'error' ? 'bg-rose-600' : 'bg-[#14141A]'
            }`}
          >
            <CheckCircleIcon
              size={15}
              className={actionNotice.type === 'error' ? 'text-white shrink-0' : 'text-[#6BFF91] shrink-0'}
            />
            <span>{actionNotice.text}</span>
          </div>
        )}

        {/* Content Area */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto space-y-6 min-w-0">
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
                    onClick={() => openClientProfileModal(configuringClient)}
                    className="px-4 py-2 rounded-full bg-[#F5F5F5] hover:bg-[#EBEBEB] text-black text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <SettingsIcon size={14} className="text-[#525866]" />
                    <span>Профиль / Пароль</span>
                  </button>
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
                  { id: 'phone' as const, label: '2. Телефония и SIP-линия ВАТС' },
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
                      try {
                        await ispAdminSaveClientWorkspace(adminToken, configuringClient.id, { sipSettings: nextSip });
                        setClientSip(nextSip);
                        await loadAdminData();
                        showToast('Настройки телефонии и перевода клиента сохранены');
                      } catch (err: any) {
                        showToast(err?.message || 'Ошибка сохранения настроек телефонии', 'error');
                        throw err;
                      }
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
                      try {
                        await ispAdminSaveClientWorkspace(adminToken, configuringClient.id, { telegramSettings: nextTg });
                        setClientTg(nextTg);
                        showToast('Telegram-уведомления клиента сохранены');
                      } catch (err: any) {
                        showToast(err?.message || 'Ошибка сохранения Telegram-настроек', 'error');
                        throw err;
                      }
                    }}
                    webhookSettings={clientWh}
                    onSaveWebhook={async (nextWh) => {
                      try {
                        await ispAdminSaveClientWorkspace(adminToken, configuringClient.id, { webhookSettings: nextWh });
                        setClientWh(nextWh);
                        showToast('CRM-вебхук клиента сохранён');
                      } catch (err: any) {
                        showToast(err?.message || 'Ошибка сохранения CRM-вебхука', 'error');
                        throw err;
                      }
                    }}
                    allowIntegrationSettings={true}
                    defaultOpenIntegrations={true}
                  />
                ) : (
                  <div className="max-w-lg mx-auto rounded-[28px] overflow-hidden shadow-[0_24px_60px_-20px_rgba(0,0,0,0.45)]">
                    <LiveBotTester agent={clientAgent} />
                  </div>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* TAB 1: OVERVIEW (Roomify Bento Workspace) */}
              {activeTab === 'overview' && (
                <AdminOverviewBento
                  clients={clients}
                  monthlyInvoices={monthlyInvoices}
                  telephonyLogs={telephonyLogs}
                  leadRequests={leadRequests}
                  systemHealth={systemHealth}
                  totalRevenueByn={totalRevenueByn}
                  totalMinutesSpent={totalMinutesSpent}
                  totalActiveClients={totalActiveClients}
                  isDbConnected={isDbConnected}
                  isLoadingAdminData={isLoadingAdminData}
                  onRefresh={async () => {
                    await loadAdminData();
                    showToast('Данные платформы обновлены из MySQL');
                  }}
                  onCreateClient={(lead) => openCreateFromLead(lead)}
                  onOpenFirstSip={() => {
                    const target = clients.find((c) => !c.assignedDid);
                    if (target) {
                      openSipModalForClient(target);
                    } else {
                      setActiveTab('clients');
                      showToast('У всех клиентов линии привязаны — выберите компанию в таблице');
                    }
                  }}
                  onOpenClientConfig={(client) => void handleOpenClientConfigurator(client)}
                  onNavigateTab={(tab) => {
                    setActiveTab(tab);
                    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'auto' });
                  }}
                  onCloseMonth={() => setIsCloseMonthConfirmOpen(true)}
                />
              )}

              {/* TAB 2: CLIENTS */}
              {activeTab === 'clients' && (
                <div className="space-y-5">
                  {leadRequests.length > 0 && (
                    <div className="p-4 rounded-2xl bg-white border border-emerald-600/25 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-bold text-emerald-700 uppercase tracking-wider">
                          🔥 Входящие заявки с сайта ({leadRequests.filter((lr) => lr.status !== 'converted' && lr.status !== 'archived').length} активных)
                        </div>
                        {leadRequests.some((lr) => lr.status === 'converted' || lr.status === 'archived') && (
                          <button
                            type="button"
                            onClick={() => setShowArchivedLeads((v) => !v)}
                            className="text-[11px] font-semibold text-[#525866] hover:text-[#14141A] cursor-pointer"
                          >
                            {showArchivedLeads ? 'Скрыть архив и подключённых' : `Показать историю (${leadRequests.filter((lr) => lr.status === 'converted' || lr.status === 'archived').length})`}
                          </button>
                        )}
                      </div>
                      <div className="divide-y divide-black/[0.06]">
                        {leadRequests
                          .filter((lr) => showArchivedLeads || (lr.status !== 'converted' && lr.status !== 'archived'))
                          .slice(0, showArchivedLeads ? 25 : 8)
                          .map((lr) => (
                            <div
                              key={lr.id}
                              className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                            >
                              <div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-semibold text-black">{lr.contactName}</span>
                                  {lr.companyName && lr.companyName !== lr.contactName ? (
                                    <span className="text-[#525252]"> ({lr.companyName})</span>
                                  ) : null}
                                  <span className="text-emerald-700">• {lr.businessSphere}</span>
                                  {lr.status === 'in_progress' && (
                                    <span className="px-2 py-0.5 rounded-full bg-[#FEF3DC] text-[#B26A00] text-[10px] font-semibold">
                                      В работе
                                    </span>
                                  )}
                                  {lr.status === 'converted' && (
                                    <span className="px-2 py-0.5 rounded-full bg-[#E7F8EE] text-[#16804A] text-[10px] font-semibold">
                                      Подключён
                                    </span>
                                  )}
                                  {lr.status === 'archived' && (
                                    <span className="px-2 py-0.5 rounded-full bg-[#F4F5FA] text-[#6B7280] text-[10px] font-semibold">
                                      Архив
                                    </span>
                                  )}
                                </div>
                                <div className="text-[#737373] font-mono text-[11px]">
                                  {lr.ownerPhone}
                                  {lr.contactChannel ? ` • ${lr.contactChannel === 'call' ? 'Звонок' : lr.contactChannel === 'viber' ? 'Viber' : 'Telegram'}` : ''}
                                  {lr.telegramUsername ? ` (${lr.telegramUsername})` : ''}
                                  {lr.unp ? ` • УНП ${lr.unp}` : ''} • {lr.createdAt}
                                </div>
                                {lr.commentOrLink ? (
                                  <div className="text-[11px] text-[#525252] mt-0.5 break-all">
                                    {lr.commentOrLink}
                                  </div>
                                ) : null}
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5 shrink-0 self-start sm:self-auto">
                                {lr.status !== 'in_progress' && lr.status !== 'converted' && (
                                  <button
                                    type="button"
                                    onClick={() => void handleUpdateLeadRequestStatus(lr.id, 'in_progress')}
                                    className="px-3 py-1.5 rounded-full bg-[#FEF3DC] hover:bg-[#fde8be] text-[#B26A00] font-semibold text-xs cursor-pointer"
                                  >
                                    В работе
                                  </button>
                                )}
                                {lr.status !== 'archived' && lr.status !== 'converted' && (
                                  <button
                                    type="button"
                                    onClick={() => void handleUpdateLeadRequestStatus(lr.id, 'archived')}
                                    className="px-3 py-1.5 rounded-full bg-[#F5F5F5] hover:bg-[#E5E5E5] text-[#525252] font-semibold text-xs cursor-pointer"
                                  >
                                    В архив
                                  </button>
                                )}
                                {lr.status !== 'converted' && (
                                  <button
                                    type="button"
                                    onClick={() => openCreateFromLead(lr)}
                                    className="px-3.5 py-1.5 rounded-full bg-[#0A0A0A] hover:bg-[#262626] text-white font-semibold text-xs cursor-pointer"
                                  >
                                    Создать аккаунт →
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row items-start sm:items-end justify-between gap-3">
                    <div>
                      <h2 className="text-[22px] font-bold tracking-[-0.025em] text-[#14141A]">
                        Управление клиентами под ключ
                      </h2>
                      <p className="text-xs text-[#6B7280] mt-0.5">
                        Единый тариф 0.65 BYN/мин • Порог безопасности 100 BYN • Настройка сценария и телефонии
                      </p>
                    </div>

                    <div className="inline-flex items-center gap-1 p-1 rounded-full bg-white border border-[#E6E8F0]">
                      {[
                        { id: 'all' as const, label: `Все клиенты (${clients.length})` },
                        { id: 'active' as const, label: `Активные (${totalActiveClients})` },
                        { id: 'paused' as const, label: `На паузе (${clients.length - totalActiveClients})` },
                      ].map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setClientStatusFilter(f.id)}
                          className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                            clientStatusFilter === f.id
                              ? 'bg-[#2F44FF] text-white shadow-[0_6px_14px_-6px_rgba(47,68,255,0.7)]'
                              : 'text-[#6B7280] hover:text-[#14141A]'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="bg-white border border-[#E6E8F0] rounded-[22px] overflow-hidden shadow-[0_10px_28px_-20px_rgba(20,20,26,0.14)]">
                    <div className="overflow-x-auto voxi-scroll" role="region" tabIndex={0} aria-label="Таблица данных, прокручивается по горизонтали">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#F7F8FC] text-[#6B7280] font-semibold border-b border-[#E6E8F0] uppercase tracking-[0.05em] text-[10px]">
                          <tr>
                            <th className="px-2.5 py-3">Организация / УНП</th>
                            <th className="px-2.5 py-3">Контакты</th>
                            <th className="px-2.5 py-3">Счёт / Лимит</th>
                            <th className="px-2.5 py-3">Линия</th>
                            <th className="px-2.5 py-3">Статус</th>
                            <th className="px-2.5 py-3 text-right">Настройка</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#ECEEF5]">
                          {filteredClients.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="px-4 py-10 text-center text-[#717684]">
                                {clientStatusFilter === 'paused'
                                  ? 'Нет клиентов на паузе.'
                                  : clientStatusFilter === 'active'
                                  ? 'Нет активных клиентов.'
                                  : 'Клиенты не найдены. Нажмите «+ Создать клиента», чтобы подключить компанию под ключ.'}
                              </td>
                            </tr>
                          ) : (
                            filteredClients.map((client) => {
                              const hasSipLine = Boolean(client.assignedDid?.trim() || client.sipStatus === 'connected');
                              return (
                              <tr key={client.id} className="hover:bg-[#F7F8FC]/80 transition-colors">
                                <td className="px-2.5 py-3 max-w-[210px]">
                                  <div className="font-semibold text-[#14141A] truncate" title={client.companyName}>{client.companyName}</div>
                                  <div className="text-[11px] text-[#6B7280] truncate">
                                    {client.unp ? (
                                      <>
                                        УНП: <span className="font-mono text-[#525866]">{client.unp}</span> •{' '}
                                      </>
                                    ) : null}
                                    {client.businessSphere || client.city}
                                  </div>
                                </td>
                                <td className="px-2.5 py-3 max-w-[195px]">
                                  <div className="text-[#14141A] truncate" title={client.email}>{client.email}</div>
                                  <div className="text-[11px] text-[#6B7280] font-mono whitespace-nowrap">{client.phone}</div>
                                </td>
                                <td className="px-2.5 py-3 whitespace-nowrap">
                                  <div className="font-bold text-[#14141A] text-[12.5px] font-mono tabular-nums">
                                    {(client.unpaidDebtByn ?? 0).toFixed(2)} / {client.creditLimitByn || 100} BYN
                                  </div>
                                  <div className="text-[10.5px] text-[#6B7280]">
                                    {(client.ratePerMinute || 0.65).toFixed(2)} BYN/мин • {client.spentMinutesTotal.toFixed(1)} мин
                                  </div>
                                </td>
                                <td className="px-2.5 py-3 whitespace-nowrap">
                                  <span className="inline-flex items-center gap-1.5 uppercase font-semibold text-[11px] text-[#14141A]">
                                    <span className={`w-2 h-2 rounded-full ${hasSipLine ? 'bg-[#22C55E]' : 'bg-[#D1D5DB]'}`} />
                                    {client.sipProvider}
                                  </span>
                                  {client.assignedDid ? (
                                    <div className="text-[10.5px] font-mono text-[#2F44FF] mt-0.5">{client.assignedDid}</div>
                                  ) : (
                                    <div className="text-[10px] text-[#9CA3AF] mt-0.5">Не привязана</div>
                                  )}
                                </td>
                                <td className="px-2.5 py-3 whitespace-nowrap">
                                  <div className="flex flex-col items-start gap-1">
                                    <button
                                      type="button"
                                      onClick={() => handleToggleClientActive(client.id)}
                                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10.5px] font-semibold cursor-pointer transition-colors ${
                                        client.isActive
                                          ? 'bg-[#E7F8EE] text-[#16804A] hover:bg-[#d5f3e2]'
                                          : 'bg-[#FEF3DC] text-[#B26A00] hover:bg-[#fde8be]'
                                      }`}
                                    >
                                      <span className={`w-1.5 h-1.5 rounded-full ${client.isActive ? 'bg-[#16804A]' : 'bg-[#B26A00]'}`} />
                                      {client.isActive ? 'Активен' : 'Пауза'}
                                    </button>
                                    {client.billingStatus === 'suspended' && (
                                      <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 text-[10px] font-semibold">
                                        Лимит / долг
                                      </span>
                                    )}
                                    {client.billingStatus === 'grace' && (
                                      <span className="px-2 py-0.5 rounded-full bg-[#FEF3DC] text-[#B26A00] text-[10px] font-semibold">
                                        Льготный срок
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="px-2.5 py-3 text-right">
                                  <div className="flex flex-wrap 2xl:flex-nowrap items-center gap-1.5 justify-end">
                                    <button
                                      type="button"
                                      onClick={() => openClientProfileModal(client)}
                                      className="px-2.5 py-1.5 rounded-full bg-[#F4F5FA] hover:bg-[#E6E8F0] text-[#14141A] font-semibold text-[11px] whitespace-nowrap transition-colors cursor-pointer"
                                    >
                                      Профиль
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openSipModalForClient(client)}
                                      className="px-2.5 py-1.5 rounded-full bg-[#EEF0FF] hover:bg-[#dfe3ff] text-[#2F44FF] font-semibold text-[11px] whitespace-nowrap transition-colors cursor-pointer"
                                    >
                                      SIP-линия
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void handleOpenClientConfigurator(client)}
                                      className="px-2.5 py-1.5 rounded-full bg-[#14141A] hover:bg-[#2F44FF] text-white font-semibold text-[11px] whitespace-nowrap transition-colors cursor-pointer"
                                    >
                                      Настроить бота
                                    </button>
                                  </div>
                                </td>
                              </tr>
                              );
                            })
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
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                    <div>
                      <h2 className="text-[22px] font-bold tracking-[-0.025em] text-[#14141A]">
                        Ежемесячные счета (Постоплата) и Акты РБ
                      </h2>
                      <p className="text-xs text-[#6B7280] mt-0.5">
                        Закрытие 1-го числа в 00:05 + SMS со ссылкой оплаты • 7 дней на оплату • Авто-пауза при 100 BYN
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsCloseMonthConfirmOpen(true)}
                      className="px-4 py-2.5 rounded-full bg-[#14141A] hover:bg-[#2F44FF] text-white font-semibold text-xs transition-colors cursor-pointer self-start sm:self-auto shrink-0"
                    >
                      Закрыть прошлый месяц / Проверить просрочку
                    </button>
                  </div>

                  <div className="bg-white border border-[#E6E8F0] rounded-[22px] overflow-hidden shadow-[0_10px_28px_-20px_rgba(20,20,26,0.14)]">
                    <div className="px-5 py-3.5 border-b border-[#ECEEF5] flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-[11.5px] font-bold text-[#14141A] uppercase tracking-[0.06em]">
                        Счета по месяцам ({monthlyInvoices.length})
                      </h3>
                      <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-full bg-[#F7F8FC] border border-[#E6E8F0]">
                        {[
                          { id: 'all' as const, label: `Все (${monthlyInvoices.length})` },
                          {
                            id: 'unpaid' as const,
                            label: `К оплате (${monthlyInvoices.filter((i) => i.status !== 'paid').length})`,
                          },
                          {
                            id: 'overdue' as const,
                            label: `Просрочка (${monthlyInvoices.filter((i) => i.status === 'overdue').length})`,
                          },
                          {
                            id: 'paid' as const,
                            label: `Оплачены (${monthlyInvoices.filter((i) => i.status === 'paid').length})`,
                          },
                        ].map((bf) => (
                          <button
                            key={bf.id}
                            type="button"
                            onClick={() => setBillingFilter(bf.id)}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                              billingFilter === bf.id
                                ? 'bg-[#2F44FF] text-white'
                                : 'text-[#6B7280] hover:text-[#14141A]'
                            }`}
                          >
                            {bf.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="overflow-x-auto voxi-scroll" role="region" tabIndex={0} aria-label="Таблица данных, прокручивается по горизонтали">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#F7F8FC] text-[#6B7280] font-semibold border-b border-[#E6E8F0] uppercase tracking-[0.05em] text-[10px]">
                          <tr>
                            <th className="px-3 py-3">Клиент / Счёт</th>
                            <th className="px-3 py-3">Период</th>
                            <th className="px-3 py-3">Минуты × 0.65 BYN</th>
                            <th className="px-3 py-3">К оплате</th>
                            <th className="px-3 py-3">Срок</th>
                            <th className="px-3 py-3">Статус</th>
                            <th className="px-3 py-3 text-right">Действия</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#ECEEF5]">
                          {(() => {
                            const visibleInvoices = monthlyInvoices.filter((inv) => {
                              if (billingFilter === 'unpaid') return inv.status !== 'paid';
                              if (billingFilter === 'overdue') return inv.status === 'overdue';
                              if (billingFilter === 'paid') return inv.status === 'paid';
                              return true;
                            });
                            if (visibleInvoices.length === 0) {
                              return (
                                <tr>
                                  <td colSpan={7} className="px-4 py-8 text-center text-[#717684]">
                                    Счетов по выбранному фильтру пока нет
                                  </td>
                                </tr>
                              );
                            }
                            return visibleInvoices.map((inv) => (
                              <tr key={inv.id} className="hover:bg-[#F7F8FC]/80 transition-colors">
                                <td className="px-3 py-3 max-w-[190px]">
                                  <div className="font-semibold text-[#14141A] truncate" title={inv.companyName}>{inv.companyName}</div>
                                  <div className="text-[11px] text-[#6B7280] font-mono truncate">{inv.invoiceNumber}</div>
                                </td>
                                <td className="px-3 py-3 font-mono text-[#14141A] whitespace-nowrap">{inv.periodYm}</td>
                                <td className="px-3 py-3 text-[#525866] font-mono text-[11px] whitespace-nowrap">
                                  <div>
                                    {inv.billableMinutes.toFixed(1)} мин × {(inv.ratePerMinute || 0.65).toFixed(2)} BYN
                                  </div>
                                  {inv.subscriptionFeeByn > 0 && (
                                    <div className="text-[10px] text-[#717684] font-sans">
                                      + абонплата {inv.subscriptionFeeByn.toFixed(2)} BYN
                                    </div>
                                  )}
                                </td>
                                <td className="px-3 py-3 font-bold text-[#14141A] font-mono tabular-nums whitespace-nowrap">
                                  {inv.remainingDueByn.toFixed(2)} BYN
                                </td>
                                <td className="px-3 py-3 text-[#6B7280] text-[11px] whitespace-nowrap">
                                  {inv.dueDate || 'Конец месяца'}
                                </td>
                                <td className="px-3 py-3 whitespace-nowrap">
                                  <span
                                    className={`px-2.5 py-1 rounded-full text-[10.5px] font-semibold ${
                                      inv.status === 'paid'
                                        ? 'bg-[#E7F8EE] text-[#16804A]'
                                        : inv.status === 'overdue'
                                        ? 'bg-rose-50 text-rose-700'
                                        : inv.status === 'issued'
                                        ? 'bg-[#FEF3DC] text-[#B26A00]'
                                        : 'bg-[#EEF0FF] text-[#2F44FF]'
                                    }`}
                                  >
                                    {inv.status === 'paid' && 'Оплачен'}
                                    {inv.status === 'overdue' && 'Просрочен'}
                                    {inv.status === 'issued' && 'Выставлен'}
                                    {inv.status === 'open' && 'Открыт'}
                                  </span>
                                </td>
                                <td className="px-3 py-3 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1.5 justify-end">
                                    {inv.totalAmountByn > 0 && (
                                      <button
                                        type="button"
                                        onClick={() => handleOpenInvoiceAct(inv)}
                                        className="px-2.5 py-1.5 rounded-full bg-[#EEF0FF] hover:bg-[#dfe3ff] text-[#2F44FF] text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer inline-flex items-center gap-1"
                                      >
                                        <DocumentTextIcon size={13} />
                                        <span>Акт (HTML/PDF)</span>
                                      </button>
                                    )}
                                    {inv.status !== 'paid' && (
                                      <button
                                        type="button"
                                        onClick={() => setConfirmPayInvoice(inv)}
                                        className="px-2.5 py-1.5 rounded-full bg-[#14141A] hover:bg-[#16804A] text-white text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer"
                                      >
                                        Оплачен
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            ));
                          })()}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Transactions & Completion Acts */}
                  <div className="bg-white border border-[#E6E8F0] rounded-[22px] overflow-hidden shadow-[0_10px_28px_-20px_rgba(20,20,26,0.14)]">
                    <div className="px-5 py-3.5 border-b border-[#ECEEF5]">
                      <h3 className="text-[11.5px] font-bold text-[#14141A] uppercase tracking-[0.06em]">
                        Транзакции и первичные акты ({transactions.length})
                      </h3>
                    </div>
                    <div className="overflow-x-auto voxi-scroll" role="region" tabIndex={0} aria-label="Таблица данных, прокручивается по горизонтали">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#F7F8FC] text-[#6B7280] font-semibold border-b border-[#E6E8F0] uppercase tracking-[0.05em] text-[10px]">
                          <tr>
                            <th className="px-3 py-3">Организация</th>
                            <th className="px-3 py-3">Сумма</th>
                            <th className="px-3 py-3">Минут</th>
                            <th className="px-3 py-3">Метод</th>
                            <th className="px-3 py-3">Счёт / чек</th>
                            <th className="px-3 py-3">Дата</th>
                            <th className="px-3 py-3 text-right">Первичный акт</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#ECEEF5]">
                          {transactions.length === 0 ? (
                            <tr>
                              <td colSpan={7} className="px-4 py-8 text-center text-[#717684]">
                                Оплаченных транзакций пока нет
                              </td>
                            </tr>
                          ) : transactions.map((tx) => (
                            <tr key={tx.id} className="hover:bg-[#F7F8FC]/80 transition-colors">
                              <td className="px-3 py-3 max-w-[190px]">
                                <div className="font-semibold text-[#14141A] truncate" title={tx.clientName}>{tx.clientName}</div>
                                {tx.unp && <div className="text-[11px] text-[#6B7280] font-mono">УНП: {tx.unp}</div>}
                              </td>
                              <td className="px-3 py-3 font-bold text-[#14141A] text-sm font-mono tabular-nums whitespace-nowrap">
                                {tx.amountByn.toFixed(2)} BYN
                              </td>
                              <td className="px-3 py-3 text-[#525866] whitespace-nowrap">{tx.minutesAdded} мин</td>
                              <td className="px-3 py-3 whitespace-nowrap">
                                <span className="px-2.5 py-1 rounded-full text-[10.5px] font-semibold bg-[#F4F5FA] text-[#525866]">
                                  {tx.paymentMethod === 'bepaid_card' && 'Карта (bePaid)'}
                                  {tx.paymentMethod === 'erip' && 'ЕРИП (bePaid)'}
                                  {tx.paymentMethod === 'bank_transfer_act' && 'Безнал (р/с)'}
                                </span>
                              </td>
                              <td className="px-3 py-3 font-mono text-[#6B7280] text-[11px] whitespace-nowrap">{tx.invoiceNumber}</td>
                              <td className="px-3 py-3 text-[#6B7280] text-[11px] whitespace-nowrap">{tx.createdAt}</td>
                              <td className="px-3 py-3 text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => handleOpenCompletionAct(tx)}
                                  className="px-2.5 py-1.5 rounded-full bg-[#EEF0FF] hover:bg-[#dfe3ff] text-[#2F44FF] text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer inline-flex items-center gap-1.5 ml-auto"
                                >
                                  <DocumentTextIcon size={14} />
                                  <span>Акт (HTML/PDF)</span>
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
              {activeTab === 'telephony' && (() => {
                const testCallsCount = telephonyLogs.filter((l) => l.isTest).length;
                const scopedLogs = showTestTelephony ? telephonyLogs : telephonyLogs.filter((l) => !l.isTest);
                const visibleLogs = scopedLogs.filter((l) => telephonyFilter === 'all' || l.status === telephonyFilter);
                return (
                <div className="space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                    <div>
                      <h2 className="text-[22px] font-bold tracking-[-0.025em] text-[#14141A]">
                        Мониторинг телефонии и качества диалогов
                      </h2>
                      <p className="text-xs text-[#6B7280] mt-0.5">
                        Поток перехваченных звонков • Лимит 5 мин на вызов • Антиспам до 5 состоявшихся звонков/час с одного номера
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                      {testCallsCount > 0 && (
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
                      )}
                      <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-full bg-white border border-[#E6E8F0]">
                        {[
                          { id: 'all' as const, label: `Все (${scopedLogs.length})` },
                          {
                            id: 'lead_captured' as const,
                            label: `Заявки (${scopedLogs.filter((l) => l.status === 'lead_captured').length})`,
                          },
                          {
                            id: 'transferred' as const,
                            label: `Перевод (${scopedLogs.filter((l) => l.status === 'transferred').length})`,
                          },
                          {
                            id: 'amd_filtered' as const,
                            label: `AMD (${scopedLogs.filter((l) => l.status === 'amd_filtered').length})`,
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
                    ) : visibleLogs.map((log) => (
                      <div key={log.id} className="p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs hover:bg-[#F7F8FC]/60 transition-colors">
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
                            <span className="text-[#717684] text-[11px] font-mono">{log.timestamp}</span>
                          </div>
                          <div className="text-[#525866]">
                            Звонок от: <span className="font-semibold text-[#14141A]">{log.callerPhone}</span> • Транк: {log.sipTrunk} • Длительность: {log.durationSeconds} сек
                          </div>
                          <p className="text-[#525866] text-xs bg-[#F7F8FC] p-3 rounded-[14px] border border-[#ECEEF5] mt-2">
                            «{log.transcriptSnippet}»
                          </p>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="font-bold text-[#14141A] text-sm font-mono tabular-nums">
                            {log.costByn > 0
                              ? `+${log.costByn.toFixed(2)} BYN`
                              : log.status === 'amd_filtered'
                              ? '0.00 BYN (AMD)'
                              : '0.00 BYN (бесплатно)'}
                          </div>
                          <span
                            className={`inline-block mt-1.5 px-2.5 py-1 rounded-full text-[10.5px] font-semibold ${
                              log.status === 'amd_filtered'
                                ? 'bg-[#FEF3DC] text-[#B26A00]'
                                : 'bg-[#E7F8EE] text-[#16804A]'
                            }`}
                          >
                            {log.status === 'lead_captured' && 'Заявка зафиксирована'}
                            {log.status === 'transferred' && 'Перевод на менеджера'}
                            {log.status === 'amd_filtered' && 'AMD: робот отсечен'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                );
              })()}

              {/* TAB 5: SETTINGS (Roomify 2-Column Bento) */}
              {activeTab === 'settings' && (
                <div className="space-y-5">
                  <div>
                    <h2 className="text-[22px] font-bold tracking-[-0.025em] text-[#14141A]">
                      Глобальные условия платформы Voxi.by
                    </h2>
                    <p className="text-xs text-[#6B7280] mt-0.5">
                      Единые фиксированные условия постоплаты и защиты для всех клиентов
                    </p>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    <div className="lg:col-span-7 p-6 rounded-[22px] bg-white border border-[#E6E8F0] space-y-4 text-xs text-[#525866]">
                      <h3 className="text-[12px] font-bold uppercase tracking-[0.06em] text-[#14141A]">
                        Фиксированные правила биллинга и безопасности
                      </h3>
                      <ul className="space-y-2.5">
                        <li className="flex items-center justify-between gap-3 p-3 rounded-[14px] bg-[#F7F8FC] border border-[#ECEEF5]">
                          <span>Настройка под ключ и ежемесячная абонплата</span>
                          <strong className="font-mono text-[#14141A] whitespace-nowrap shrink-0">0.00 BYN</strong>
                        </li>
                        <li className="flex items-center justify-between gap-3 p-3 rounded-[14px] bg-[#F7F8FC] border border-[#ECEEF5]">
                          <span>Единая ставка перехвата (посекундно, без НДС)</span>
                          <strong className="font-mono text-[#2F44FF] whitespace-nowrap shrink-0">0.65 BYN / мин</strong>
                        </li>
                        <li className="flex items-center justify-between gap-3 p-3 rounded-[14px] bg-[#F7F8FC] border border-[#ECEEF5]">
                          <span>Защитный порог постоплаты (авто-пауза + SMS bePaid)</span>
                          <strong className="font-mono text-[#14141A] whitespace-nowrap shrink-0">100.00 BYN</strong>
                        </li>
                        <li className="flex items-center justify-between gap-3 p-3 rounded-[14px] bg-[#F7F8FC] border border-[#ECEEF5]">
                          <span>Потолок длительности одного диалога (Yandex Realtime API)</span>
                          <strong className="font-mono text-[#14141A] whitespace-nowrap shrink-0">5 минут (300 сек)</strong>
                        </li>
                        <li className="flex items-center justify-between gap-3 p-3 rounded-[14px] bg-[#F7F8FC] border border-[#ECEEF5]">
                          <span>Антиспам с одного телефонного номера</span>
                          <strong className="font-mono text-[#14141A] whitespace-nowrap shrink-0">5 состоявшихся звонков в час</strong>
                        </li>
                      </ul>
                    </div>

                    <div
                      style={{
                        backgroundColor: '#2F44FF',
                        backgroundImage:
                          'repeating-linear-gradient(-45deg, rgba(255,255,255,0.08) 0px, rgba(255,255,255,0.08) 5px, transparent 5px, transparent 11px), linear-gradient(135deg, #2F44FF 0%, #495BFF 100%)',
                      }}
                      className="lg:col-span-5 p-6 rounded-[22px] bg-[#2F44FF] text-white flex flex-col justify-between gap-5 shadow-[0_18px_40px_-20px_rgba(47,68,255,0.6)]"
                    >
                      <div className="space-y-3">
                        <div className="text-[11px] font-bold uppercase tracking-[0.06em] text-white/80">
                          Юридический оператор РБ
                        </div>
                        <div className="text-lg font-bold leading-snug">
                          ИП Беляков Кирилл Олегович
                        </div>
                        <div className="inline-flex items-center px-3 py-1 rounded-full bg-white/15 font-mono text-xs font-semibold">
                          УНП 193991846
                        </div>
                        <p className="text-xs text-white/80 leading-relaxed pt-1">
                          220045, Республика Беларусь, г. Минск, ул. Наполеона Орды, д. 11, кв. 58. Р/с (IBAN): BY88ALFA30132G19399184600000 в ЗАО «Альфа-Банк», БИК ALFABY2X. Первичные учётные документы формируются единолично согласно постановлению Минфина РБ № 13.
                        </p>
                      </div>
                      <div className="space-y-3">
                        <div className="rounded-[14px] bg-white/12 border border-white/15 p-3.5 text-[11px] text-white/90">
                          Соответствие Закону РБ № 99-З «О защите персональных данных» и обязательное оповещение о записи звонка.
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard?.writeText(
                              'ИП Беляков Кирилл Олегович, УНП 193991846, 220045, Республика Беларусь, г. Минск, ул. Наполеона Орды, д. 11, кв. 58, р/с BY88ALFA30132G19399184600000 в ЗАО «Альфа-Банк», БИК ALFABY2X'
                            );
                            showToast('Реквизиты ИП и IBAN скопированы в буфер обмена');
                          }}
                          className="w-full py-2.5 px-4 rounded-full bg-white text-[#14141A] hover:bg-[#F4F5FA] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <CopyIcon size={14} />
                          <span>Скопировать реквизиты ИП</span>
                        </button>
                      </div>
                    </div>
                  </div>
                  {/* Production .env & Integrations Readiness Checklist */}
                  {systemHealth && (
                    <div className="p-6 rounded-[22px] bg-white border border-[#E6E8F0] space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-[12px] font-bold uppercase tracking-[0.06em] text-[#14141A]">
                            Готовность продакшена (.env и интеграции на сервере)
                          </h3>
                          <p className="text-xs text-[#6B7280] mt-0.5">
                            Автоматическая проверка конфигурации сервера без раскрытия секретных ключей
                          </p>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                        {[
                          { label: 'MySQL (ISPmanager)', ok: systemHealth.dbConnected, note: systemHealth.dbConnected ? 'Подключена' : 'Нет связи' },
                          { label: 'Yandex AI Studio (Realtime / GPT / TTS)', ok: systemHealth.yandexAiConfigured, note: systemHealth.yandexAiConfigured ? 'Настроен' : 'Нет ключей' },
                          {
                            label: 'Платёжный шлюз bePaid',
                            ok: systemHealth.bepaidConfigured && !systemHealth.bepaidTestMode,
                            warn: systemHealth.bepaidConfigured && systemHealth.bepaidTestMode,
                            note: !systemHealth.bepaidConfigured
                              ? 'Не настроен'
                              : systemHealth.bepaidTestMode
                              ? 'Тестовый режим'
                              : systemHealth.bepaidEripLive
                              ? 'Боевой + ЕРИП'
                              : 'Боевой (карты)',
                          },
                          { label: 'SIP-шлюз Voximplant.ru', ok: systemHealth.voximplantConfigured, note: systemHealth.voximplantConfigured ? 'Настроен' : 'Нет ключей' },
                          { label: 'Секрет /api/voice-webhook', ok: systemHealth.voiceWebhookSecretConfigured, note: systemHealth.voiceWebhookSecretConfigured ? 'Защищён' : 'Не задан' },
                          {
                            label: 'Telegram-бот и чат админа',
                            ok: systemHealth.telegramBotConfigured && systemHealth.telegramAdminChatConfigured,
                            note: systemHealth.telegramBotConfigured && systemHealth.telegramAdminChatConfigured ? 'Активен' : 'Не настроен',
                          },
                          { label: 'SMTP-почта (сброс паролей)', ok: systemHealth.smtpConfigured, note: systemHealth.smtpConfigured ? 'Настроен' : 'Fallback mail()' },
                          { label: 'SMS-шлюз (SMS.by / RocketSMS)', ok: systemHealth.smsGatewayConfigured, note: systemHealth.smsGatewayConfigured ? 'Активен' : 'Не настроен' },
                          { label: 'Google Calendar Service Account', ok: systemHealth.googleServiceAccountConfigured, note: systemHealth.googleServiceAccountConfigured ? 'Настроен (JWT)' : 'Опционально' },
                          { label: 'Секрет авто-биллинга (CRON_SECRET)', ok: systemHealth.cronSecretConfigured, note: systemHealth.cronSecretConfigured ? 'Задан' : 'Не задан' },
                        ].map((item) => (
                          <div
                            key={item.label}
                            className="p-3 rounded-[14px] bg-[#F7F8FC] border border-[#ECEEF5] flex items-center justify-between gap-2"
                          >
                            <span className="font-medium text-[#14141A] truncate" title={item.label}>
                              {item.label}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-bold shrink-0 ${
                                item.ok
                                  ? 'bg-[#E7F8EE] text-[#16804A]'
                                  : item.warn
                                  ? 'bg-[#FEF3DC] text-[#B26A00]'
                                  : 'bg-rose-50 text-rose-700'
                              }`}
                            >
                              {item.note}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Modal 4: Close Month Confirmation (Safety Guard) */}
      {isCloseMonthConfirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Подтверждение закрытия расчётного периода"
          className="fixed inset-0 z-50 bg-[#14141A]/45 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white border border-[#E6E8F0] rounded-[24px] p-6 max-w-md w-full space-y-4 shadow-[0_28px_70px_-24px_rgba(20,20,26,0.35)]">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-[#14141A] text-base">Закрыть расчётный месяц?</h3>
              <button
                type="button"
                aria-label="Закрыть"
                onClick={() => setIsCloseMonthConfirmOpen(false)}
                className="text-[#717684] hover:text-[#14141A] cursor-pointer p-1"
              >
                ✕
              </button>
            </div>
            <p className="text-xs text-[#525866] leading-relaxed">
              Будут закрыты открытые счета за прошлый период, выставлены счета на оплату (срок 7 дней) и проверена просрочка по неоплаченным счетам (просроченные линии ставятся на паузу).
            </p>
            <div className="p-3 rounded-[14px] bg-[#F7F8FC] border border-[#ECEEF5] text-xs text-[#525866] flex items-center justify-between">
              <span>Открытых / выставленных счетов:</span>
              <strong className="font-mono text-[#14141A]">
                {monthlyInvoices.filter((i) => i.status !== 'paid').length}
              </strong>
            </div>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                autoFocus
                onClick={() => setIsCloseMonthConfirmOpen(false)}
                className="flex-1 py-2.5 rounded-full bg-[#F4F5FA] hover:bg-[#ECEEF5] text-[#14141A] font-semibold text-xs transition-colors cursor-pointer"
              >
                Отмена
              </button>
              <button
                type="button"
                disabled={isClosingMonth}
                onClick={() => void handleCloseMonth()}
                className="flex-1 py-2.5 rounded-full bg-[#14141A] hover:bg-[#2F44FF] text-white font-semibold text-xs transition-colors cursor-pointer disabled:opacity-50"
              >
                {isClosingMonth ? 'Закрытие…' : 'Подтвердить'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 1: Virtual PBX SIP Line Assignment */}
      {selectedClientForSip && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Настройка SIP-линии ВАТС клиента"
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white border border-black/[0.08] rounded-[24px] p-6 max-w-md w-full space-y-4 shadow-[0_28px_70px_-24px_rgba(0,0,0,0.35)]">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-black text-sm">Привязка SIP-линии ВАТС клиента</h3>
              <button
                type="button"
                aria-label="Закрыть"
                onClick={() => setSelectedClientForSip(null)}
                className="text-[#737373] hover:text-black cursor-pointer p-1"
              >
                ✕
              </button>
            </div>

            <div className="text-xs text-[#404040]">
              Клиент: <span className="font-semibold text-black">{selectedClientForSip.companyName}</span>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[#404040] mb-1">Оператор / ВАТС:</label>
                <div className="grid grid-cols-5 gap-1">
                  {(
                    [
                      { id: 'a1', label: 'А1', srv: 'sip.a1.by:5060' },
                      { id: 'mts', label: 'МТС', srv: 'sip.mts.by:5060' },
                      { id: 'beltelecom', label: 'БТК', srv: 'sip.beltelecom.by:5060' },
                      { id: 'life', label: 'life:)', srv: 'sip.life.com.by:5060' },
                      { id: 'other', label: 'Другая', srv: '' },
                    ] as const
                  ).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setSipFormProvider(p.id);
                        if (
                          p.srv &&
                          (!sipFormServer.trim() ||
                            ['sip.a1.by:5060', 'sip.mts.by:5060', 'sip.beltelecom.by:5060', 'sip.life.com.by:5060'].includes(
                              sipFormServer.trim()
                            ))
                        ) {
                          setSipFormServer(p.srv);
                        }
                      }}
                      className={`py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                        sipFormProvider === p.id
                          ? 'bg-[#14141A] text-white'
                          : 'bg-[#F5F5F5] text-[#525252] hover:bg-[#EBEBEB]'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[#404040] mb-1">Номер линии клиента (АОН / SIP DID):</label>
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
                disabled={isSavingSip}
                onClick={handleSaveClientSip}
                className="flex-1 py-2.5 rounded-full bg-[#0A0A0A] hover:bg-[#262626] text-white font-medium text-xs transition-colors cursor-pointer disabled:opacity-50"
              >
                {isSavingSip ? 'Сохранение…' : 'Сохранить SIP-линию'}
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

      {/* Modal 5: Confirm Mark Invoice Paid */}
      {confirmPayInvoice && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Подтверждение оплаты счёта"
          className="fixed inset-0 z-50 bg-[#14141A]/45 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white border border-[#E6E8F0] rounded-[24px] p-6 max-w-md w-full space-y-4 shadow-[0_28px_70px_-24px_rgba(20,20,26,0.35)]">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-[#14141A] text-base">Отметить счёт оплаченным?</h3>
              <button
                type="button"
                aria-label="Закрыть"
                onClick={() => setConfirmPayInvoice(null)}
                className="text-[#717684] hover:text-[#14141A] cursor-pointer p-1"
              >
                ✕
              </button>
            </div>
            <div className="p-3.5 rounded-[14px] bg-[#F7F8FC] border border-[#ECEEF5] space-y-1 text-xs">
              <div className="font-semibold text-[#14141A]">{confirmPayInvoice.companyName}</div>
              <div className="text-[#525866] font-mono">
                Счёт {confirmPayInvoice.invoiceNumber} • Период {confirmPayInvoice.periodYm}
              </div>
              <div className="text-[#14141A] font-mono font-bold text-sm pt-1">
                Сумма к проведению: {confirmPayInvoice.remainingDueByn.toFixed(2)} BYN
              </div>
            </div>
            <p className="text-xs text-[#525866] leading-relaxed">
              Оплата будет зафиксирована как безналичный перевод по р/с, сформируется транзакция в журнале актов, а заблокированная линия клиента автоматически активируется.
            </p>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmPayInvoice(null)}
                className="flex-1 py-2.5 rounded-full bg-[#F4F5FA] hover:bg-[#ECEEF5] text-[#14141A] font-semibold text-xs transition-colors cursor-pointer"
              >
                Отмена
              </button>
              <button
                type="button"
                disabled={isMarkingInvoicePaid}
                onClick={() => void handleMarkInvoicePaid(confirmPayInvoice.id)}
                className="flex-1 py-2.5 rounded-full bg-[#16804A] hover:bg-[#136d3e] text-white font-semibold text-xs transition-colors cursor-pointer disabled:opacity-50"
              >
                {isMarkingInvoicePaid ? 'Проведение…' : 'Подтвердить оплату'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 6: Edit Client Profile, Billing Status, Bonus Minutes & Password Reset */}
      {editingClient && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Профиль и доступы клиента"
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white border border-black/[0.08] rounded-[24px] p-6 max-w-lg w-full space-y-4 shadow-[0_28px_70px_-24px_rgba(0,0,0,0.35)] max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#2F44FF]">
                  ПРОФИЛЬ · РЕКВИЗИТЫ · ДОСТУПЫ
                </div>
                <h3 className="font-bold text-black text-base mt-0.5">{editingClient.companyName}</h3>
              </div>
              <button
                type="button"
                aria-label="Закрыть"
                onClick={() => setEditingClient(null)}
                className="text-[#737373] hover:text-black cursor-pointer p-1"
              >
                ✕
              </button>
            </div>

            {profileError && (
              <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-800 text-xs">
                {profileError}
              </div>
            )}

            <form onSubmit={handleSaveClientProfile} className="space-y-3 text-xs">
              <div>
                <label className="block text-[#404040] mb-1 font-medium">Название компании или ИП *</label>
                <input
                  type="text"
                  required
                  value={editCompanyName}
                  onChange={(e) => setEditCompanyName(e.target.value)}
                  className="w-full bg-[#F5F5F5] border border-black/[0.12] rounded-xl px-3.5 py-2 text-sm text-black focus:outline-none focus:border-black"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#404040] mb-1 font-medium">УНП (9 цифр)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={9}
                    value={editUnp}
                    onChange={(e) => setEditUnp(e.target.value.replace(/\D+/g, '').slice(0, 9))}
                    className="w-full bg-[#F5F5F5] border border-black/[0.12] rounded-xl px-3.5 py-2 text-sm font-mono text-black focus:outline-none focus:border-black"
                  />
                </div>
                <div>
                  <label className="block text-[#404040] mb-1 font-medium">Телефон директора (SMS)</label>
                  <input
                    type="tel"
                    value={editOwnerPhone}
                    onChange={(e) => setEditOwnerPhone(e.target.value)}
                    className="w-full bg-[#F5F5F5] border border-black/[0.12] rounded-xl px-3.5 py-2 text-sm font-mono text-black focus:outline-none focus:border-black"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#404040] mb-1 font-medium">Email для входа *</label>
                  <input
                    type="email"
                    required
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    className="w-full bg-[#F5F5F5] border border-black/[0.12] rounded-xl px-3.5 py-2 text-sm text-black focus:outline-none focus:border-black"
                  />
                </div>
                <div>
                  <label className="block text-[#404040] mb-1 font-medium">Город</label>
                  <input
                    type="text"
                    value={editCity}
                    onChange={(e) => setEditCity(e.target.value)}
                    className="w-full bg-[#F5F5F5] border border-black/[0.12] rounded-xl px-3.5 py-2 text-sm text-black focus:outline-none focus:border-black"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#404040] mb-1 font-medium">Сфера бизнеса</label>
                  <input
                    type="text"
                    value={editSphere}
                    onChange={(e) => setEditSphere(e.target.value)}
                    className="w-full bg-[#F5F5F5] border border-black/[0.12] rounded-xl px-3.5 py-2 text-sm text-black focus:outline-none focus:border-black"
                  />
                </div>
                <div>
                  <label className="block text-[#404040] mb-1 font-medium">Статус биллинга</label>
                  <select
                    value={editBillingStatus}
                    onChange={(e) => setEditBillingStatus(e.target.value as 'active' | 'grace' | 'suspended')}
                    className="w-full bg-[#F5F5F5] border border-black/[0.12] rounded-xl px-3 py-2 text-sm text-black focus:outline-none focus:border-black"
                  >
                    <option value="active">Активен (active)</option>
                    <option value="grace">Льготный срок (grace)</option>
                    <option value="suspended">Приостановлен (suspended)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-[#404040] mb-1 font-medium">Ставка минуты (BYN, без НДС)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.05"
                    max="10"
                    value={editRatePerMinute}
                    onChange={(e) => setEditRatePerMinute(e.target.value)}
                    className="w-full bg-[#F5F5F5] border border-black/[0.12] rounded-xl px-3.5 py-2 text-sm font-mono text-black focus:outline-none focus:border-black"
                  />
                </div>
                <div>
                  <label className="block text-[#404040] mb-1 font-medium">Лимит постоплаты (BYN)</label>
                  <input
                    type="number"
                    step="10"
                    min="10"
                    max="50000"
                    value={editCreditLimitByn}
                    onChange={(e) => setEditCreditLimitByn(e.target.value)}
                    className="w-full bg-[#F5F5F5] border border-black/[0.12] rounded-xl px-3.5 py-2 text-sm font-mono text-black focus:outline-none focus:border-black"
                  />
                </div>
                <p className="sm:col-span-2 text-[11px] text-[#6B7280] leading-snug">
                  По умолчанию 0.65 BYN/мин и 100 BYN (мягкое SMS-уведомление уходит на 80% лимита).
                </p>
              </div>

              <div className="pt-2 border-t border-[#ECEEF5] space-y-2.5">
                <div className="font-semibold text-[#14141A] text-[11.5px]">
                  Реквизиты юрлица для Актов № 13 и счетов на оплату
                </div>
                <div>
                  <label className="block text-[#404040] mb-1 font-medium">Юридический адрес</label>
                  <input
                    type="text"
                    value={editLegalAddress}
                    onChange={(e) => setEditLegalAddress(e.target.value)}
                    placeholder="220000, г. Минск, ул. Притыцкого, д. 10, оф. 5"
                    className="w-full bg-[#F5F5F5] border border-black/[0.12] rounded-xl px-3.5 py-2 text-sm text-black focus:outline-none focus:border-black"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[#404040] mb-1 font-medium">Расчётный счёт (IBAN)</label>
                    <input
                      type="text"
                      maxLength={34}
                      value={editBankIban}
                      onChange={(e) => setEditBankIban(e.target.value.toUpperCase())}
                      placeholder="BY00ALFA3012..."
                      className="w-full bg-[#F5F5F5] border border-black/[0.12] rounded-xl px-3.5 py-2 text-sm font-mono text-black focus:outline-none focus:border-black"
                    />
                  </div>
                  <div>
                    <label className="block text-[#404040] mb-1 font-medium">БИК банка (BIC)</label>
                    <input
                      type="text"
                      maxLength={16}
                      value={editBankBic}
                      onChange={(e) => setEditBankBic(e.target.value.toUpperCase())}
                      placeholder="ALFABY2X"
                      className="w-full bg-[#F5F5F5] border border-black/[0.12] rounded-xl px-3.5 py-2 text-sm font-mono text-black focus:outline-none focus:border-black"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[#404040] mb-1 font-medium">Наименование банка</label>
                    <input
                      type="text"
                      value={editBankName}
                      onChange={(e) => setEditBankName(e.target.value)}
                      placeholder="ЗАО «Альфа-Банк», г. Минск"
                      className="w-full bg-[#F5F5F5] border border-black/[0.12] rounded-xl px-3.5 py-2 text-sm text-black focus:outline-none focus:border-black"
                    />
                  </div>
                  <div>
                    <label className="block text-[#404040] mb-1 font-medium">Подписант (должность, ФИО)</label>
                    <input
                      type="text"
                      value={editSignatoryName}
                      onChange={(e) => setEditSignatoryName(e.target.value)}
                      placeholder="Директор Иванов И. И."
                      className="w-full bg-[#F5F5F5] border border-black/[0.12] rounded-xl px-3.5 py-2 text-sm text-black focus:outline-none focus:border-black"
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="submit"
                  disabled={isSavingProfile}
                  className="flex-1 py-2.5 rounded-full bg-[#14141A] hover:bg-[#2F44FF] text-white font-semibold text-xs transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isSavingProfile ? 'Сохранение…' : 'Сохранить профиль'}
                </button>
              </div>
            </form>

            {/* Quick Bonus Minutes & Password Reset Utilities */}
            <div className="pt-3 border-t border-[#ECEEF5] space-y-3 text-xs">
              <div className="p-3.5 rounded-[14px] bg-[#F7F8FC] border border-[#ECEEF5] flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-[#14141A]">Бонусные минуты (0.00 BYN)</div>
                  <div className="text-[11px] text-[#6B7280]">
                    Текущий бонус-баланс: <strong className="font-mono text-[#14141A]">{editingClient.balanceMinutes.toFixed(1)} мин</strong>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={1}
                    max={5000}
                    value={bonusMinutesInput}
                    onChange={(e) => setBonusMinutesInput(e.target.value)}
                    className="w-20 bg-white border border-[#E6E8F0] rounded-lg px-2.5 py-1.5 text-xs font-mono text-[#14141A]"
                  />
                  <button
                    type="button"
                    disabled={isAddingBonus}
                    onClick={() => void handleAddBonusMinutes()}
                    className="px-3 py-1.5 rounded-full bg-[#EEF0FF] hover:bg-[#dfe3ff] text-[#2F44FF] font-semibold text-xs cursor-pointer disabled:opacity-50"
                  >
                    {isAddingBonus ? '…' : '+ Начислить'}
                  </button>
                </div>
              </div>

              <div className="p-3.5 rounded-[14px] bg-[#F7F8FC] border border-[#ECEEF5] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[#14141A]">Сброс пароля клиента</div>
                    <div className="text-[11px] text-[#6B7280]">
                      Сгенерирует новый пароль и завершит старые сессии
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={isResettingPassword}
                    onClick={() => void handleResetClientPassword()}
                    className="px-3 py-1.5 rounded-full bg-[#14141A] hover:bg-rose-600 text-white font-semibold text-xs transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {isResettingPassword ? 'Сброс…' : 'Сгенерировать новый'}
                  </button>
                </div>

                {resetCredsResult && (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-600/25 space-y-1.5 font-mono text-[11.5px] text-[#14141A]">
                    <div>Email: <strong>{resetCredsResult.email}</strong></div>
                    <div>Новый пароль: <strong className="text-emerald-700">{resetCredsResult.password}</strong></div>
                    <button
                      type="button"
                      onClick={() => {
                        const origin = typeof window !== 'undefined' ? window.location.origin : 'https://voxi.by';
                        void navigator.clipboard?.writeText(
                          `Обновлённые доступы в личный кабинет Voxi.by (${resetCredsResult.companyName}):\n` +
                            `🔗 Вход: ${origin}/login\n` +
                            `📧 Email: ${resetCredsResult.email}\n` +
                            `🔑 Новый пароль: ${resetCredsResult.password}`
                        );
                        showToast('Новые доступы скопированы в буфер обмена');
                      }}
                      className="mt-1 inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#14141A] text-white font-sans text-[11px] font-semibold cursor-pointer"
                    >
                      <CopyIcon size={12} />
                      <span>Скопировать доступы</span>
                    </button>
                  </div>
                )}
              </div>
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
                    <span>Скопировать сообщение с доступами</span>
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
                  {actPreviewData.unp ? `, УНП ${actPreviewData.unp}` : ''}
                  {actPreviewData.legalAddress ? `, ${actPreviewData.legalAddress}` : ''}
                  {actPreviewData.bankIban ? `, р/с ${actPreviewData.bankIban}` : ''}
                  {actPreviewData.bankName ? `, ${actPreviewData.bankName}` : ''}
                  {actPreviewData.bankBic ? `, БИК ${actPreviewData.bankBic}` : ''}.
                  {actPreviewData.signatoryName ? ` (${actPreviewData.signatoryName})` : ''}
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
