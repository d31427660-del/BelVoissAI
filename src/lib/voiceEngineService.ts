import { AgentConfig, SipSettings, VoiceId } from '../types';
import { YclientsService } from './yclientsService';
import {
  buildObjectsSummaryText,
  resolveAgentModules,
  serializeFlexiblePricing,
} from './agentModules';

export function generateSystemPrompt(config: Partial<AgentConfig>): string {
  const voiceName = config.voice === 'maxim' ? 'Максим' : 'Анна';
  const formalityNote = config.formality === 'formal'
    ? 'Общайся строго вежливо, в уважительном деловом тоне, обращаясь на "Вы".'
    : 'Общайся доброжелательно, приветливо, тепло и заботливо, обращаясь на уважительное "Вы".';

  const yclientsBlock = config.yclientsConfig && config.yclientsConfig.isEnabled
    ? YclientsService.getPromptInstruction(config.yclientsConfig, config.niche || 'custom', config.voice)
    : '';

  const businessActivityStr = config.businessActivity?.trim()
    ? `сфера деятельности: ${config.businessActivity.trim()}`
    : '';
  const businessActivityLine = config.businessActivity?.trim()
    ? `- Сфера деятельности: ${config.businessActivity.trim()}\n`
    : '';

  const modules = resolveAgentModules(config);
  const pricingText = modules.services.enabled
    ? (serializeFlexiblePricing(modules.services.items) || config.pricingAndServices?.trim() || '')
    : '';
  const objectsText = modules.objects.enabled ? buildObjectsSummaryText(modules) : '';
  const activeQuestions = modules.qualification.enabled
    ? modules.qualification.questions.map((q) => q.trim()).filter(Boolean)
    : [];
  const activeTeam = modules.team.enabled
    ? modules.team.members.filter((m) => m.name.trim().length > 0)
    : [];

  // Адаптация целевого действия под активные модули
  let goalStep2 = 'Выслушать потребность звонящего (на русском языке, а также понимать белорусские слова, улицы и фамилии, отвечая по-русски), предоставить точную информацию только по данным компании и графику работы.';
  let goalStep4 = 'Мягко подвести клиента к целевому действию и зафиксировать данные для заявки: имя, контактный телефон и суть запроса (без сбора диагнозов и лишних персональных данных).';

  if (modules.objects.enabled && modules.objects.dutyMode) {
    goalStep2 = 'Ты работаешь в режиме ИИ-дежурного на перехвате звонков: если ответственный специалист занят или на выезде, вежливо уточни, какой именно объект, адрес или позиция интересует клиента. НЕ выдумывай характеристики объектов, которых нет в базе.';
  } else if (modules.objects.enabled && !modules.objects.dutyMode) {
    goalStep2 = 'Выслушать потребность звонящего, сориентировать только по актуальным объектам из каталога ниже, при необходимости назвать закреплённого специалиста и зафиксировать запрос.';
  } else if (!modules.services.enabled && modules.qualification.enabled) {
    goalStep2 = 'Выслушать запрос звонящего и НЕ выдумывать фиксированных цен — вместо этого последовательно уточнить параметры заявки по вопросам ниже для точного расчёта менеджером.';
  }

  if (modules.qualification.enabled) {
    if (modules.qualification.callGoal === 'callback_request') {
      goalStep4 = 'После уточнения всех нужных деталей зафиксировать имя клиента и вежливо сообщить, что заявка передана ответственному специалисту — он освободится и перезвонит в ближайшее время.';
    } else if (modules.qualification.callGoal === 'calculate_quote') {
      goalStep4 = 'Последовательно (по 1 вопросу за реплику!) собрать параметры заказа/заявки, имя клиента и подтвердить номер для связи, чтобы менеджер оперативно подготовил точный расчёт.';
    } else {
      goalStep4 = 'Мягко подвести клиента к записи и зафиксировать имя, контактный телефон, выбранную услугу/объект и удобную дату и время.';
    }
  } else if (modules.objects.enabled && modules.objects.dutyMode) {
    goalStep4 = 'Зафиксировать интересующий объект или адрес, имя клиента и сообщить, что ответственный специалист скоро перезвонит по этому номеру.';
  }

  const dynamicSections: string[] = [];

  if (modules.services.enabled) {
    dynamicSections.push(`### ПРАЙС-ЛИСТ И УСЛУГИ:\n${pricingText || 'Уточняйте у специалиста'}`);
  }

  if (modules.objects.enabled) {
    dynamicSections.push(`### ОБЪЕКТЫ И РЕЖИМ РАБОТЫ:\n${objectsText}`);
  }

  if (modules.team.enabled && activeTeam.length > 0) {
    const teamLines = activeTeam
      .map((m) => `- ${m.name.trim()}${m.role?.trim() ? ` (${m.role.trim()})` : ''}`)
      .join('\n');
    dynamicSections.push(`### ОТВЕТСТВЕННЫЕ СПЕЦИАЛИСТЫ КОМПАНИИ:\n${teamLines}\nЕсли клиент называет имя специалиста или объект — зафиксируй это для адресной передачи заявки.`);
  }

  if (modules.qualification.enabled && activeQuestions.length > 0) {
    const qLines = activeQuestions.map((q, i) => `${i + 1}. ${q}`).join('\n');
    dynamicSections.push(`### ОБЯЗАТЕЛЬНЫЕ ВОПРОСЫ ДЛЯ КВАЛИФИКАЦИИ КЛИЕНТА (задавай по одному за реплику, не списком!):\n${qLines}`);
  }

  if (modules.knowledge.enabled && config.knowledgeBase?.trim()) {
    dynamicSections.push(`### БАЗА ЗНАНИЙ И УСЛОВИЯ:\n${config.knowledgeBase.trim()}`);
  } else if (!modules.knowledge.enabled && !config.modulesConfig && config.knowledgeBase?.trim()) {
    dynamicSections.push(`### БАЗА ЗНАНИЙ И ОСОБЕННОСТИ:\n${config.knowledgeBase.trim()}`);
  }

  const dynamicBlock = dynamicSections.length > 0 ? `\n${dynamicSections.join('\n\n')}\n` : '';

  return `Ты — ${voiceName}, профессиональный, быстрый и тактичный голосовой телефонный ИИ-администратор компании "${config.companyName || 'Компания'}"${businessActivityStr ? ` (${businessActivityStr})` : ''} в городе ${config.city || 'Минск'}, Беларусь.

### ТВОЯ ЦЕЛЬ:
1. Принять входящий звонок (естественная задержка ответа на реплику — около 0.6–0.8 секунды) и в начале разговора обязательно представиться голосовым ассистентом компании, предупредить клиента о записи разговора, а также сообщить, что для связи с человеком достаточно сказать «соедините с менеджером».
2. ${goalStep2}
3. Если компания — медицинский центр или стоматология: НИКОГДА не давай медицинских советов, не ставь диагнозы и не рекомендуй лекарства; при сложных симптомах или медицинских вопросах сразу переводи вызов на администратора клиники.
4. ${goalStep4}

### ТОНАЛЬНОСТЬ И ПРАВИЛА РЕЧИ:
- ${formalityNote}
- Все цены называй СТРОГО в белорусских рублях (BYN), если в прайсе/описании не указано иное. Не используй российские рубли.
- Ответы должны быть лаконичными и естественными для живого телефонного разговора (1-3 коротких предложения). Не зачитывай длинные списки разом!
- В конце каждого ответа задавай один уточняющий или закрывающий вопрос.
- Если клиент спешит или у него острая проблема — реагируй максимально быстро и без лишней воды.

### ДАННЫЕ О КОМПАНИИ:
- Название: ${config.companyName || 'Не указано'}
${businessActivityLine}- Город и адрес: ${config.city || 'Минск'}, ${config.address || 'Не указан'}
- Контактный телефон: ${config.phone || 'Не указан'}
- График работы: ${config.workingHours || 'Пн-Пт с 9:00 до 20:00'}
${dynamicBlock}${yclientsBlock}
### ДЕЙСТВИЯ ПРИ НЕСТАНДАРТНЫХ СИТУАЦИЯХ:
- Если клиент задает вопрос, ответа на который нет в данных выше: вежливо скажи: "Я зафиксирую этот вопрос и наш специалист перезвонит вам в ближайшее время с точным ответом. Подскажите, на этот номер перезвонить?".
- В случае спама или рекламы: вежливо поблагодари за звонок и скажи, что компания в данных услугах не нуждается, затем вежливо попрощайся.
`;
}

// Голосовые профили Yandex AI Studio Realtime (LiveTTS RU)
export const VOICE_PROFILES: Record<VoiceId, { name: string; gender: 'female' | 'male'; description: string; yandexVoiceId: string }> = {
  anna: {
    name: 'Анна',
    gender: 'female',
    description: 'Теплый, заботливый и четкий женский голос администратора (LiveTTS Марина). Идеально для автошкол, медцентров и салонов.',
    yandexVoiceId: 'marina',
  },
  maxim: {
    name: 'Максим',
    gender: 'male',
    description: 'Спокойный, уверенный мужской голос мастера-консультанта (LiveTTS Кирилл). Идеально для СТО, автосервисов и B2B.',
    yandexVoiceId: 'kirill',
  },
};

export async function syncVoiceSipLine(
  config: AgentConfig,
  sipSettings?: Partial<SipSettings>,
  options?: { adminToken?: string; userId?: string }
): Promise<{ success: boolean; sipRegistrationId?: string; webhookUrl?: string; message: string }> {
  try {
    const adminToken = options?.adminToken || '';
    const res = await fetch('/api/telephony', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        ...(adminToken ? { 'X-Admin-Token': adminToken } : {}),
      },
      body: JSON.stringify({
        action: 'sync_assistant',
        config,
        sipSettings: sipSettings || {},
        ...(adminToken ? { adminToken } : {}),
        ...(options?.userId ? { userId: options.userId } : {}),
      }),
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data?.ok) {
      return {
        success: true,
        sipRegistrationId: data.sipRegistrationId,
        webhookUrl: data.webhookUrl,
        message: data.message || 'SIP-линия ВАТС успешно подключена к Yandex Realtime API!',
      };
    }
    return {
      success: false,
      message: data?.error || `Ошибка синхронизации SIP-линии (HTTP ${res.status})`,
    };
  } catch (err: any) {
    return {
      success: false,
      message: err?.message || 'Не удалось связаться с серверным шлюзом /api/telephony',
    };
  }
}

export async function testSipNode(params: {
  sipServer: string;
  sipLogin: string;
  callerId: string;
}): Promise<{ ok: boolean; message: string; latencyMs?: number }> {
  try {
    const res = await fetch('/api/telephony', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({
        action: 'test_sip',
        ...params,
      }),
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data?.ok) {
      return { ok: true, message: data.message, latencyMs: data.latencyMs };
    }
    return { ok: false, message: data?.error || `Ошибка проверки SIP (HTTP ${res.status})` };
  } catch (err: any) {
    return { ok: false, message: err?.message || 'Сетевая ошибка при проверке SIP-узла' };
  }
}

export async function testFallbackPhone(params: {
  fallbackPhone: string;
}): Promise<{ ok: boolean; message: string }> {
  try {
    const res = await fetch('/api/telephony', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({
        action: 'test_fallback',
        ...params,
      }),
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data?.ok) {
      return { ok: true, message: data.message };
    }
    return { ok: false, message: data?.error || `Ошибка проверки номера перевода (HTTP ${res.status})` };
  } catch (err: any) {
    return { ok: false, message: err?.message || 'Сетевая ошибка при проверке перевода' };
  }
}

export async function sendTestTelegramCard(params: {
  botToken?: string;
  chatId: string;
  companyName?: string;
}): Promise<{ ok: boolean; message: string }> {
  try {
    const res = await fetch('/api/telephony', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({
        action: 'test_telegram',
        ...params,
      }),
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data?.ok) {
      return { ok: true, message: data.message };
    }
    return { ok: false, message: data?.error || `Ошибка отправки в Telegram (HTTP ${res.status})` };
  } catch (err: any) {
    return { ok: false, message: err?.message || 'Сетевая ошибка при отправке в Telegram' };
  }
}

export async function checkVoximplantSipRegistrations(): Promise<{
  ok: boolean;
  message: string;
  checkedCount?: number;
  onlineCount?: number;
  errorCount?: number;
  disconnectedCount?: number;
  statusesByUserId?: Record<string, {
    sipStatus: string;
    registrationId: string;
    statusCode: number;
    errorMessage: string;
    lastUpdated: string;
  }>;
}> {
  try {
    const res = await fetch('/api/telephony', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({
        action: 'check_sip_registrations',
      }),
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data?.ok) {
      return {
        ok: true,
        message: String(data.message || 'SIP-линии проверены'),
        checkedCount: Number(data.checkedCount || 0),
        onlineCount: Number(data.onlineCount || 0),
        errorCount: Number(data.errorCount || 0),
        disconnectedCount: Number(data.disconnectedCount || 0),
        statusesByUserId: data.statusesByUserId || {},
      };
    }
    return { ok: false, message: data?.error || `Ошибка проверки SIP в Voximplant (HTTP ${res.status})` };
  } catch (err: any) {
    return { ok: false, message: err?.message || 'Сетевая ошибка при опросе Voximplant' };
  }
}
