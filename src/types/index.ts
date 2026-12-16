export type BusinessNiche = 
  | 'driving_school' 
  | 'auto_service' 
  | 'medical_clinic' 
  | 'beauty_salon' 
  | 'custom';

export type VoiceId = 'anna' | 'maxim';
export type CallSentiment = 'positive' | 'neutral' | 'negative';
export type CallGoalType = 'book_slot' | 'callback_request' | 'calculate_quote';

export interface AgentServiceItem {
  id: string;
  name: string;
  price: string;
}

export interface AgentTeamMember {
  id: string;
  name: string;
  role?: string;
  phoneOrExt?: string;
  telegramChatId?: string;
}

export interface AgentObjectItem {
  id: string;
  title: string;
  details: string;
  assigneeId?: string;
}

export interface AgentModulesConfig {
  services: {
    enabled: boolean;
    items: AgentServiceItem[];
  };
  objects: {
    enabled: boolean;
    dutyMode: boolean;
    items: AgentObjectItem[];
  };
  team: {
    enabled: boolean;
    members: AgentTeamMember[];
  };
  qualification: {
    enabled: boolean;
    callGoal: CallGoalType;
    questions: string[];
  };
  knowledge: {
    enabled: boolean;
  };
}

export interface YclientsSlotConfig {
  isEnabled: boolean;
  companyId: string;
  yclientsCompanyId?: string;
  yclientsPartnerToken?: string;
  googleCalendarId?: string;
  googleOAuthToken?: string;
  partnerToken: string;
  platform: 'none' | 'yclients' | 'google_calendar';
  autoBookSlots: boolean;
  notifyClientSms: boolean;
  selectedStaff?: string;
  liveSlotCheckingEnabled?: boolean;
  slotDurationMinutes?: number;
  availableDaysAhead?: number;
}

export interface CallerNotificationConfig {
  isEnabled: boolean;
  channel: 'sms' | 'viber' | 'telegram';
  provider: 'sms_by' | 'rocketsms' | 'viber_business' | 'webhook' | 'mock';
  template: string;
  sendMapLink: boolean;
  notifyOnlyOnLead: boolean;
  senderName?: string;
  apiKey?: string;
  apiLogin?: string;
  webhookUrl?: string;
  testPhone?: string;
}

export interface AgentQuickNotes {
  dailyPromo?: string;
  temporaryHours?: string;
  dutyTransferPhone?: string;
  updatedAt?: string;
}

export interface AgentConfig {
  id: string;
  name: string;
  niche: BusinessNiche;
  businessActivity?: string; // Произвольная сфера деятельности (напр., "Аренда спецтехники", "Юридические консультации")
  voice: VoiceId;
  speechRate: number; // 0.8 to 1.2
  formality: 'formal' | 'friendly';
  companyName: string;
  city: string;
  address: string;
  phone: string;
  workingHours: string;
  pricingAndServices: string;
  knowledgeBase: string;
  modulesConfig?: AgentModulesConfig;
  firstMessage: string;
  // Direct Caller Notifications (Priority 1)
  callerNotification?: CallerNotificationConfig;
  quickNotes?: AgentQuickNotes;
  systemPrompt: string;
  sipRegistrationId?: string;
  yclientsConfig?: YclientsSlotConfig;
  autoFollowUp?: {
    isEnabled: boolean;
    channel: 'telegram' | 'sms' | 'both';
    sendOnLeadOnly: boolean;
    template?: string;
  };
  isActive: boolean;
  updatedAt: string;
}

export interface SipSettings {
  provider: 'mts' | 'a1' | 'beltelecom' | 'life' | 'other' | 'axatel' | 'unitalk' | 'zadarma' | 'custom';
  sipServer: string;
  sipLogin: string;
  sipPassword?: string;
  callerId: string;
  assignedDid?: string; // Выделенный номер из пула Виртуальной АТС А1 платформы для переадресации
  status: 'connected' | 'disconnected' | 'testing';
  lastPing?: string;
  // BYO-SIP & Fallback
  byoSipMode: boolean;
  fallbackEnabled: boolean;
  fallbackPhone: string;
  fallbackTrigger: 'human_request' | 'conflict_or_emergency' | 'all';
  // Warm Handoff & SIP Transfer (Priority 2)
  warmTransferEnabled: boolean;
  transferNumber?: string;
  transferPhone: string;
  transferTriggers: ('human_request' | 'conflict' | 'conflict_or_complaint' | 'complex_query')[];
  whisperMessage: string;
  sendSummaryBeforeTransfer?: boolean;
  sendTelegramSummaryOnTransfer: boolean;
  // Law 99-Z & NCZPD Compliance
  piiMaskingEnabled: boolean;
  recordingDisclaimerEnabled: boolean;
  disclaimerText: string;
}

export interface TelegramSettings {
  botToken: string;
  chatId: string;
  isEnabled: boolean;
  notifyOnLead: boolean;
  notifyOnMissed: boolean;
}

export interface WebhookSettings {
  webhookUrl: string;
  secretKey: string;
  isEnabled: boolean;
  sendFormat: 'json_standard' | 'bitrix24' | 'amocrm';
}

export interface TranscriptMessage {
  speaker: 'caller' | 'assistant';
  text: string;
  time: string;
}

export interface CapturedLeadData {
  clientName?: string;
  phone?: string;
  service?: string;
  topicKind?: 'service' | 'object' | 'inquiry';
  objectOrTopic?: string;
  qualificationAnswers?: string;
  assignedAgentName?: string;
  assignedAgentNotified?: boolean;
  preferredDate?: string;
  preferredTime?: string;
  cityOrBranch?: string;
  vehicleOrDetails?: string;
  estimatedPriceByn?: number;
  urgency?: 'high' | 'medium' | 'normal';
}

export interface MinutePackage {
  id: string;
  name: string;
  minutes: number;
  priceByn: number;
  ratePerMinute: number;
  badge?: string;
  isPopular?: boolean;
  savingsPercent?: number;
  description: string;
}

export interface CallLog {
  id: string;
  isTest?: boolean;
  handledStatus?: 'new' | 'in_progress' | 'done';
  niche?: BusinessNiche;
  callerNumber: string;
  callerName?: string;
  timestamp: string;
  durationSeconds: number;
  status: 'lead_captured' | 'consultation' | 'forwarded' | 'spam';
  dealValueByn: number;
  costByn?: number;
  audioDuration: string;
  summary: string;
  sentiment?: CallSentiment;
  tags?: string[];
  followUpSent?: boolean;
  followUpChannel?: 'telegram' | 'sms' | 'none';
  followUpText?: string;
  callerFollowUpSent?: boolean;
  callerFollowUpChannel?: 'sms' | 'viber' | 'telegram';
  callerFollowUpText?: string;
  bookedSlot?: {
    date: string;
    time: string;
    service?: string;
    isRealtimeChecked: boolean;
  };
  transferDetails?: {
    targetPhone: string;
    reason: 'human_request' | 'conflict' | 'complex_query';
    summarySentToStaff: boolean;
  };
  capturedData: CapturedLeadData;
  transcript: TranscriptMessage[];
}

export interface MonthlyInvoice {
  id: string;
  periodYm: string;
  invoiceNumber: string;
  billableMinutes: number;
  freeMinutesUsed: number;
  ratePerMinute: number;
  minutesAmountByn: number;
  subscriptionFeeByn: number;
  paidEarlyByn: number;
  totalAmountByn: number;
  remainingDueByn: number;
  status: 'open' | 'issued' | 'paid' | 'overdue';
  payUrl?: string | null;
  issuedAt: string | null;
  dueDate: string | null;
  paidAt: string | null;
}

export interface UserBillingSummary {
  mode: 'postpaid';
  numberRentalMode: 'rental' | 'own_sip';
  monthlySubscriptionByn: number;
  creditLimitByn: number;
  billingStatus: 'active' | 'grace' | 'suspended';
  freeMinutesRemaining: number;
  currentPeriodYm: string;
  currentInvoice: MonthlyInvoice | null;
  unpaidDebtByn: number;
  overdueInvoicesCount: number;
  invoices: MonthlyInvoice[];
}

export interface UserCallStats {
  totalCalls: number;
  leadsCount: number;
  savedRevenueByn: number;
}

export interface PlatformSystemHealth {
  dbConnected: boolean;
  yandexAiConfigured: boolean;
  bepaidConfigured: boolean;
  bepaidTestMode: boolean;
  bepaidEripLive: boolean;
  voximplantConfigured: boolean;
  voiceWebhookSecretConfigured: boolean;
  telegramBotConfigured: boolean;
  telegramAdminChatConfigured: boolean;
  smtpConfigured: boolean;
  smsGatewayConfigured: boolean;
  googleServiceAccountConfigured: boolean;
  cronSecretConfigured: boolean;
}

export interface UserSession {
  id: string;
  email: string;
  companyName: string;
  unp?: string;
  legalAddress?: string;
  bankIban?: string;
  bankBic?: string;
  bankName?: string;
  signatoryName?: string;
  ownerPhone?: string;
  businessSphere?: string;
  balanceMinutes: number;
  ratePerMinute: number;
  spentMinutes: number;
  billing?: UserBillingSummary;
  callStats?: UserCallStats;
}
