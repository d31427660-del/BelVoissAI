export interface PlatformClient {
  id: string;
  name: string;
  companyName: string;
  unp: string;
  legalAddress?: string;
  bankIban?: string;
  bankBic?: string;
  bankName?: string;
  signatoryName?: string;
  ownerPhone?: string;
  businessSphere?: string;
  niche: 'driving_school' | 'auto_service' | 'medical_clinic' | 'beauty_salon' | 'custom';
  city: string;
  phone: string;
  email: string;
  balanceMinutes: number;
  ratePerMinute: number;
  spentMinutesTotal: number;
  spentBynTotal: number;
  numberRentalMode?: 'rental' | 'own_sip';
  monthlySubscriptionByn?: number;
  creditLimitByn?: number;
  billingStatus?: 'active' | 'grace' | 'suspended';
  unpaidDebtByn?: number;
  currentMonthMinutes?: number;
  currentMonthAmountByn?: number;
  sipProvider: 'mts' | 'a1' | 'life' | 'beltelecom' | 'other';
  sipStatus: 'connected' | 'warning' | 'error' | 'pending' | 'disconnected';
  assignedDid?: string;
  sipServer?: string;
  sipLogin?: string;
  sipRegistrationId?: string;
  isActive: boolean;
  createdAt: string;
  contractNumber: string;
}

export interface PlatformTransaction {
  id: string;
  clientId: string;
  clientName: string;
  unp: string;
  amountByn: number;
  minutesAdded: number;
  paymentMethod: 'bepaid_card' | 'erip' | 'bank_transfer_act';
  status: 'successful' | 'pending' | 'failed';
  invoiceNumber: string;
  createdAt: string;
  actGenerated: boolean;
}

export interface PlatformTelephonyLog {
  id: string;
  clientId: string;
  companyName: string;
  callerName?: string;
  callerPhone: string;
  assistantVoice: 'anna' | 'maxim';
  durationSeconds: number;
  costByn: number;
  dealValueByn?: number;
  sipTrunk: string;
  status: 'completed' | 'lead_captured' | 'consultation' | 'transferred' | 'amd_filtered' | 'spam';
  sentiment: 'positive' | 'neutral' | 'negative';
  isTest?: boolean;
  timestamp: string;
  transcriptSnippet: string;
  transcript?: Array<{ speaker: 'caller' | 'assistant'; text: string; time?: string }>;
  capturedData?: Record<string, any>;
}

export interface PlatformAdminStats {
  totalRevenueByn: number;
  totalRealCalls: number;
  amdFilteredCalls: number;
  leadsCapturedCalls: number;
}

export interface PlatformMonthlyInvoice {
  id: string;
  userId: string;
  companyName: string;
  email: string;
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

export interface LeadRequestItem {
  id: string;
  contactName: string;
  companyName: string;
  ownerPhone: string;
  businessSphere: string;
  unp: string;
  contactChannel?: 'telegram' | 'call' | 'viber' | string;
  telegramUsername?: string;
  commentOrLink?: string;
  leadContext?: Record<string, string> | null;
  adminNote?: string;
  status: string;
  createdAt: string;
}
