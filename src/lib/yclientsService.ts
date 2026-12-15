import { BusinessNiche, YclientsSlotConfig } from '../types';

export interface YclientsStaffMember {
  id: number;
  name: string;
  specialization: string;
  rating: number;
}

export interface YclientsSlot {
  time: string;
  staffId: number;
  staffName: string;
  isAvailable: boolean;
}

export interface YclientsBookingResult {
  success: boolean;
  recordId: number;
  bookingCode: string;
  staffName: string;
  date: string;
  time: string;
  service: string;
  message: string;
}

export const DEFAULT_YCLIENTS_CONFIG: YclientsSlotConfig = {
  isEnabled: false,
  companyId: '',
  partnerToken: '',
  platform: 'yclients',
  autoBookSlots: true,
  notifyClientSms: true,
  selectedStaff: 'all'
};

export const NICHE_STAFF: Record<BusinessNiche, YclientsStaffMember[]> = {
  auto_service: [
    { id: 101, name: 'Павел Станкевич', specialization: 'Старший мастер-приёмщик (Бокс №1)', rating: 4.9 },
    { id: 102, name: 'Андрей Ковалёнок', specialization: 'Диагност / Слесарный цех (Бокс №2)', rating: 4.8 },
    { id: 103, name: 'Сергей Морозов', specialization: 'Мастер шиномонтажа и развала', rating: 4.9 },
  ],
  beauty_salon: [
    { id: 201, name: 'Алина Романовская', specialization: 'Топ-стилист / Сложное окрашивание', rating: 5.0 },
    { id: 202, name: 'Дарья Лукашевич', specialization: 'Мастер ногтевого сервиса', rating: 4.9 },
    { id: 203, name: 'Елена Жданович', specialization: 'Косметолог-эстетист', rating: 4.9 },
  ],
  driving_school: [
    { id: 301, name: 'Александр Богданович', specialization: 'Инструктор кат. B (МКПП, VW Polo)', rating: 4.9 },
    { id: 302, name: 'Павел Романов', specialization: 'Инструктор кат. B (АКПП, Renault)', rating: 5.0 },
  ],
  medical_clinic: [
    { id: 401, name: 'Д-р Лукашевич Д.В.', specialization: 'Стоматолог-хирург / Имплантолог', rating: 5.0 },
    { id: 402, name: 'Д-р Жданович Е.В.', specialization: 'Стоматолог-терапевт высшей кат.', rating: 4.9 },
  ],
  custom: [
    { id: 501, name: 'Дежурный специалист', specialization: 'Первая линия обслуживания', rating: 4.8 }
  ]
};

export class YclientsService {
  /**
   * Получить список специалистов для выбранной ниши
   */
  static getStaffList(niche: BusinessNiche): YclientsStaffMember[] {
    return NICHE_STAFF[niche] || NICHE_STAFF.custom;
  }

  /**
   * Запросить свободные окна (слоты) через YCLIENTS API на выбранную дату
   */
  static async fetchAvailableSlots(
    niche: BusinessNiche,
    dateStr: string = 'завтра',
    staffId?: number
  ): Promise<YclientsSlot[]> {
    // Симуляция обращения к API YCLIENTS (GET /api/v1/book_times/{company_id})
    await new Promise((resolve) => setTimeout(resolve, 350));

    const staffList = this.getStaffList(niche);
    const targetStaff = staffId ? staffList.filter((s) => s.id === staffId) : staffList;

    const baseTimes = ['09:30', '11:00', '14:30', '16:00', '18:30', '19:15'];
    const slots: YclientsSlot[] = [];

    targetStaff.forEach((staff, idx) => {
      // Генерируем 2-3 свободных слота для каждого специалиста
      const availableIndices = idx % 2 === 0 ? [1, 4, 5] : [0, 2, 4];
      baseTimes.forEach((time, tIdx) => {
        slots.push({
          time,
          staffId: staff.id,
          staffName: staff.name,
          isAvailable: availableIndices.includes(tIdx)
        });
      });
    });

    return slots;
  }

  static async testConnection(
    platform: 'yclients' | 'google_calendar',
    companyId: string,
    partnerToken: string
  ): Promise<{ ok: boolean; message: string }> {
    try {
      const adminToken = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('voxi_admin_token') || '' : '';
      const res = await fetch('/api/calendar', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
          ...(adminToken ? { 'X-Admin-Token': adminToken } : {}),
        },
        body: JSON.stringify({
          action: 'test_connection',
          platform,
          companyId,
          partnerToken,
          ...(adminToken ? { adminToken } : {}),
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok) {
        return { ok: true, message: data.message || 'Подключение успешно проверено!' };
      }
      return { ok: false, message: data?.error || `Ошибка подключения (HTTP ${res.status})` };
    } catch {
      return { ok: false, message: 'Не удалось связаться с сервером /api/calendar' };
    }
  }

  /**
   * Создать бронь слота в расписании (YCLIENTS или Google Calendar)
   */
  static async bookSlot(
    clientName: string,
    phone: string,
    serviceName: string,
    date: string,
    time: string,
    staffName: string,
    liveConfig?: {
      platform?: 'yclients' | 'google_calendar';
      companyId?: string;
      partnerToken?: string;
      isoDate?: string;
      staffId?: number;
    }
  ): Promise<YclientsBookingResult> {
    if (
      liveConfig?.platform &&
      liveConfig.companyId &&
      liveConfig.partnerToken
    ) {
      try {
        const adminToken = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('voxi_admin_token') || '' : '';
        const res = await fetch('/api/calendar', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
            ...(adminToken ? { 'X-Admin-Token': adminToken } : {}),
          },
          body: JSON.stringify({
            action: 'book_slot',
            platform: liveConfig.platform,
            companyId: liveConfig.companyId,
            partnerToken: liveConfig.partnerToken,
            isoDate: liveConfig.isoDate || new Date().toISOString().slice(0, 10),
            time,
            clientName,
            phone,
            service: serviceName,
            staffId: liveConfig.staffId || 0,
            ...(adminToken ? { adminToken } : {}),
          }),
        });
        const data = await res.json().catch(() => null);
        if (res.ok && data?.ok) {
          return {
            success: true,
            recordId: Number(data.recordId || 0),
            bookingCode: String(data.bookingCode || 'LIVE'),
            staffName,
            date,
            time,
            service: serviceName,
            message: String(data.message || `Запись создана (${data.bookingCode})`),
          };
        }
        return {
          success: false,
          recordId: 0,
          bookingCode: '',
          staffName,
          date,
          time,
          service: serviceName,
          message: String(data?.error || 'Не удалось создать запись в календаре. Передайте заявку менеджеру в Telegram.'),
        };
      } catch {
        return {
          success: false,
          recordId: 0,
          bookingCode: '',
          staffName,
          date,
          time,
          service: serviceName,
          message: 'Сервер календаря временно недоступен. Заявка сохранена для ручной записи.',
        };
      }
    }

    await new Promise((resolve) => setTimeout(resolve, 400));

    const recordId = Math.floor(100000 + Math.random() * 900000);
    const bookingCode = `DEMO-${Math.floor(1000 + Math.random() * 9000)}`;

    return {
      success: true,
      recordId,
      bookingCode,
      staffName,
      date,
      time,
      service: serviceName,
      message: `Демо-запись создана (${bookingCode}). Подключите YCLIENTS или Google Calendar для реальной синхронизации.`
    };
  }

  /**
   * Сформировать директиву для системного промпта LLM
   * ВАЖНО: Никогда не внедряем вымышленные ФИО специалистов в боевой промпт.
   */
  static getPromptInstruction(config: YclientsSlotConfig, _niche: BusinessNiche, voice?: string): string {
    if (!config.isEnabled || config.platform === 'none') return '';

    const isMaleVoice = voice === 'maxim';
    const bookedVerb = isMaleVoice ? 'передал заявку на запись' : 'передала заявку на запись';
    const platformLabel = config.platform === 'google_calendar' ? 'Google Calendar' : 'YCLIENTS';
    const companyNote = config.companyId?.trim() ? ` (ID филиала/календаря: ${config.companyId.trim()})` : '';

    return `\nИНТЕГРАЦИЯ С ОНЛАЙН-РАСПИСАНИЕМ (${platformLabel}${companyNote}):
- Подключена интеграция с ${platformLabel}. Не придумывай фамилии врачей, мастеров или специалистов, если они явно не указаны в Базе знаний компании выше.
- Когда клиент хочет записаться, уточни желаемую дату, удобную половину дня (утро/день/вечер), имя и контактный номер телефона.
- Если в Базе знаний указаны конкретные мастера или филиалы — используй только их. Иначе говори «к свободному специалисту».
- После уточнения времени и контактов подтверди оформление заявки по шаблону: "Отлично, ${bookedVerb} на [ДАТА] в [ВРЕМЯ]. Подтверждение и детали придут вам в сообщении."`;
  }
}
