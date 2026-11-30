import { AgentConfig, SipSettings, VoiceId } from '../types';
import { YclientsService } from './yclientsService';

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

  return `Ты — ${voiceName}, профессиональный, быстрый и тактичный голосовой телефонный ИИ-администратор компании "${config.companyName || 'Компания'}"${businessActivityStr ? ` (${businessActivityStr})` : ''} в городе ${config.city || 'Минск'}, Беларусь.

### ТВОЯ ЦЕЛЬ:
1. Принять входящий звонок (естественная задержка ответа на реплику — около 1 секунды) и в начале разговора обязательно представиться голосовым ассистентом компании, предупредить клиента о записи разговора, а также сообщить, что для связи с человеком достаточно сказать «соедините с менеджером».
2. Выслушать потребность звонящего (на русском языке, а также понимать белорусские слова, улицы и фамилии, отвечая по-русски), предоставить точную информацию только по услугам, ценам и графику работы.
3. Если компания — медицинский центр или стоматология: НИКОГДА не давай медицинских советов, не ставь диагнозы и не рекомендуй лекарства; при сложных симптомах или медицинских вопросах сразу переводи вызов на администратора клиники.
4. Мягко подвести клиента к целевому действию и зафиксировать только данные для записи: имя, контактный телефон, выбранную услугу и удобное время (без сбора диагнозов и лишних персональных данных).

### ТОНАЛЬНОСТЬ И ПРАВИЛА РЕЧИ:
- ${formalityNote}
- Все цены называй СТРОГО в белорусских рублях (BYN). Например: "1050 белорусских рублей", "60 рублей". Не используй доллары или российские рубли, если клиент прямо об этом не спросил.
- Ответы должны быть лаконичными и естественными для живого телефонного разговора (1-3 коротких предложения). Не зачитывай длинные списки разом!
- В конце каждого ответа задавай один уточняющий или закрывающий вопрос (например: "Вам удобнее утреннее или вечернее время?", "Записать вас на эту субботу?").
- Если клиент спешит или у него острая проблема — реагируй максимально быстро и без лишней воды.

### ДАННЫЕ О КОМПАНИИ:
- Название: ${config.companyName || 'Не указано'}
${businessActivityLine}- Город и адрес: ${config.city || 'Минск'}, ${config.address || 'Не указан'}
- Контактный телефон: ${config.phone || 'Не указан'}
- График работы: ${config.workingHours || 'Пн-Пт с 9:00 до 20:00'}

### ПРАЙС-ЛИСТ И УСЛУГИ:
${config.pricingAndServices || 'Уточняйте у оператора'}

### БАЗА ЗНАНИЙ И ОСОБЕННОСТИ:
${config.knowledgeBase || 'Стандартные условия'}
${yclientsBlock}
### ДЕЙСТВИЯ ПРИ НЕСТАНДАРТНЫХ СИТУАЦИЯХ:
- Если клиент задает вопрос, ответа на который нет в базе знаний: вежливо скажи: "Я зафиксирую этот вопрос и наш старший специалист перезвонит вам в течение 10 минут с точным ответом. Подскажите, на этот номер перезвонить?".
- В случае спама или рекламы: вежливо поблагодари за звонок и скажи, что компания в данных услугах не нуждается, затем вежливо попрощайся.
`;
}

// Map voices to realistic TTS / Vapi Voice IDs
export const VOICE_PROFILES: Record<VoiceId, { name: string; gender: 'female' | 'male'; description: string; vapiVoiceId: string }> = {
  anna: {
    name: 'Анна',
    gender: 'female',
    description: 'Теплый, заботливый и четкий женский голос администратора. Идеально для автошкол, медцентров и салонов.',
    vapiVoiceId: '21m00Tcm4TlvDq8ikWAM' // Rachel / ElevenLabs style
  },
  maxim: {
    name: 'Максим',
    gender: 'male',
    description: 'Спокойный, уверенный мужской голос мастера-консультанта. Идеально для СТО, автосервисов и B2B.',
    vapiVoiceId: 'ErXwobaYiN019PkySvjV' // Antoni
  }
};

export async function syncWithVapiApi(
  apiKey: string,
  config: AgentConfig,
  sipSettings?: Partial<SipSettings>,
  options?: { adminToken?: string; userId?: string }
): Promise<{ success: boolean; assistantId?: string; webhookUrl?: string; message: string; payload?: unknown }> {
  try {
    const adminToken = options?.adminToken || (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('voxi_admin_token') || '' : '');
    const res = await fetch('/api/telephony', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        ...(adminToken ? { 'X-Admin-Token': adminToken } : {}),
      },
      body: JSON.stringify({
        action: 'sync_assistant',
        apiKey: apiKey?.trim() || '',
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
        assistantId: data.assistantId,
        webhookUrl: data.webhookUrl,
        message: data.message || 'Ассистент успешно синхронизирован с Vapi.ai!',
      };
    }
    return {
      success: false,
      message: data?.error || `Ошибка синхронизации с Vapi (HTTP ${res.status})`,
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
    const adminToken = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('voxi_admin_token') || '' : '';
    const res = await fetch('/api/telephony', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        ...(adminToken ? { 'X-Admin-Token': adminToken } : {}),
      },
      body: JSON.stringify({
        action: 'test_sip',
        ...params,
        ...(adminToken ? { adminToken } : {}),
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
  assistantId?: string;
  vapiApiKey?: string;
}): Promise<{ ok: boolean; message: string }> {
  try {
    const adminToken = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('voxi_admin_token') || '' : '';
    const res = await fetch('/api/telephony', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        ...(adminToken ? { 'X-Admin-Token': adminToken } : {}),
      },
      body: JSON.stringify({
        action: 'test_fallback',
        ...params,
        ...(adminToken ? { adminToken } : {}),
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
    const adminToken = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('voxi_admin_token') || '' : '';
    const res = await fetch('/api/telephony', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        ...(adminToken ? { 'X-Admin-Token': adminToken } : {}),
      },
      body: JSON.stringify({
        action: 'test_telegram',
        ...params,
        ...(adminToken ? { adminToken } : {}),
      }),
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data?.ok) {
      return { ok: true, message: data.message };
    }
    return { ok: false, message: data?.error || `Ошибка отправки в Telegram (HTTP ${res.status})` };
  } catch (err: any) {
    return { ok: false, message: err?.message || 'Сетевая ошибка при обращении к Telegram шлюзу' };
  }
}
