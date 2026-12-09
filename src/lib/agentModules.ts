import {
  AgentConfig,
  AgentModulesConfig,
  AgentObjectItem,
  AgentServiceItem,
  AgentTeamMember,
  CallGoalType,
} from '../types';

export const CALL_GOAL_LABELS: Record<CallGoalType, { label: string; desc: string }> = {
  book_slot: {
    label: 'Запись на дату и время',
    desc: 'Предлагать свободные окна и записывать клиента на визит или просмотр',
  },
  callback_request: {
    label: 'Передача на скорый перезвон',
    desc: 'Перехватить звонок, уточнить запрос/объект и пообещать звонок ответственного специалиста',
  },
  calculate_quote: {
    label: 'Сбор данных для расчёта / замера',
    desc: 'Собрать параметры заказа или заявки без называния точной цены с потолка',
  },
};

export const QUICK_QUALIFICATION_CHIPS: string[] = [
  'По какому объекту или адресу вы звоните?',
  'Хотите записаться на просмотр или уточнить детали?',
  'Покупка за свои средства, кредит или продажа своей недвижимости?',
  'Какая марка, модель и год выпуска автомобиля?',
  'Какие ориентировочные размеры или объём работ?',
  'На какую дату, время и сколько человек планируете?',
  'Откуда и куда нужна доставка / подача техники?',
  'В какое время вам удобнее принять обратный звонок?',
];

export function formatFlexiblePrice(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  // Если введено просто число ("60" или "120.5" или "от 60"), аккуратно добавляем BYN
  if (/^(?:от\s+)?\d+(?:[.,]\d+)?$/i.test(trimmed)) {
    return `${trimmed.replace(',', '.')} BYN`;
  }
  return trimmed;
}

export function parseFlexiblePricing(raw?: string): AgentServiceItem[] {
  if (!raw?.trim()) return [];
  const lines = raw.split('\n').filter((l) => l.trim().length > 0);
  return lines.map((line, idx) => {
    const cleaned = line.replace(/^\d+[\.\)]\s*/, '').trim();
    // Сначала пробуем разделить по ":", " — ", " – " или " - "
    const sepMatch = cleaned.match(/^(.*\S)\s*(?::|—|–|\s-\s)\s*(.+)$/);
    if (sepMatch) {
      const namePart = sepMatch[1].trim();
      const pricePart = sepMatch[2].trim().replace(/\.$/, '');
      // Считаем правой частью цену/условие, если есть цифры, валюта или ключевые слова
      if (/(?:\d|byn|руб|бесплатн|запрос|договор|сутки|час|мес)/i.test(pricePart)) {
        return {
          id: `svc-${idx}-${namePart.length}`,
          name: namePart,
          price: pricePart,
        };
      }
    }
    return {
      id: `svc-${idx}-${cleaned.length}`,
      name: cleaned,
      price: '',
    };
  });
}

export function serializeFlexiblePricing(items: AgentServiceItem[]): string {
  return items
    .filter((i) => i.name.trim().length > 0)
    .map((item, idx) => {
      const priceStr = formatFlexiblePrice(item.price);
      return priceStr ? `${idx + 1}. ${item.name.trim()}: ${priceStr}` : `${idx + 1}. ${item.name.trim()}`;
    })
    .join('\n');
}

export function resolveAgentModules(agent: Partial<AgentConfig>): AgentModulesConfig {
  const existing = agent.modulesConfig;
  const legacyServices = parseFlexiblePricing(agent.pricingAndServices);
  const hasLegacyKnowledge = Boolean(agent.knowledgeBase?.trim());

  if (existing) {
    const normalizedServices: AgentServiceItem[] = Array.isArray(existing.services?.items)
      ? existing.services.items.map((item, idx) => ({
          id: item.id || `svc-${idx}`,
          name: String(item.name || ''),
          price: String(item.price || ''),
        }))
      : legacyServices;

    const normalizedObjects: AgentObjectItem[] = Array.isArray(existing.objects?.items)
      ? existing.objects.items.map((item, idx) => ({
          id: item.id || `obj-${idx}`,
          title: String(item.title || ''),
          details: String(item.details || ''),
          assigneeId: item.assigneeId ? String(item.assigneeId) : undefined,
        }))
      : [];

    const normalizedTeam: AgentTeamMember[] = Array.isArray(existing.team?.members)
      ? existing.team.members.map((m, idx) => ({
          id: m.id || `tm-${idx}`,
          name: String(m.name || ''),
          role: m.role ? String(m.role) : '',
          phoneOrExt: m.phoneOrExt ? String(m.phoneOrExt) : '',
          telegramChatId: m.telegramChatId ? String(m.telegramChatId) : '',
        }))
      : [];

    const normalizedQuestions: string[] = Array.isArray(existing.qualification?.questions)
      ? existing.qualification.questions.map((q) => String(q ?? ''))
      : [];

    const validGoal: CallGoalType =
      existing.qualification?.callGoal === 'callback_request' ||
      existing.qualification?.callGoal === 'calculate_quote' ||
      existing.qualification?.callGoal === 'book_slot'
        ? existing.qualification.callGoal
        : 'book_slot';

    return {
      services: {
        enabled: existing.services?.enabled ?? true,
        items: normalizedServices,
      },
      objects: {
        enabled: Boolean(existing.objects?.enabled),
        dutyMode: existing.objects?.dutyMode ?? true,
        items: normalizedObjects,
      },
      team: {
        enabled: Boolean(existing.team?.enabled),
        members: normalizedTeam,
      },
      qualification: {
        enabled: Boolean(existing.qualification?.enabled),
        callGoal: validGoal,
        questions: normalizedQuestions,
      },
      knowledge: {
        enabled: existing.knowledge?.enabled ?? hasLegacyKnowledge,
      },
    };
  }

  // Обратная совместимость для существующих клиентов без modulesConfig
  return {
    services: {
      enabled: true,
      items: legacyServices,
    },
    objects: {
      enabled: false,
      dutyMode: true,
      items: [],
    },
    team: {
      enabled: false,
      members: [],
    },
    qualification: {
      enabled: false,
      callGoal: 'book_slot',
      questions: [],
    },
    knowledge: {
      enabled: hasLegacyKnowledge,
    },
  };
}

export function buildObjectsSummaryText(modules: AgentModulesConfig): string {
  if (!modules.objects.enabled) return '';
  if (modules.objects.dutyMode) {
    return 'Режим ИИ-дежурного (перехват без фиксированного списка объектов): уточняй у клиента, какой именно объект, адрес или позиция его интересует, и передавай заявку ответственному специалисту.';
  }
  const teamById = new Map(modules.team.members.map((m) => [m.id, m]));
  const filled = modules.objects.items.filter((o) => o.title.trim().length > 0);
  if (filled.length === 0) {
    return 'Список объектов пока не заполнен: уточняй у клиента интересующий объект/адрес и фиксируй заявку.';
  }
  return filled
    .map((item, idx) => {
      const assignee = item.assigneeId ? teamById.get(item.assigneeId) : undefined;
      const detailsPart = item.details.trim() ? ` — ${item.details.trim()}` : '';
      const assigneePart = assignee?.name?.trim() ? ` (ответственный: ${assignee.name.trim()})` : '';
      return `${idx + 1}. ${item.title.trim()}${detailsPart}${assigneePart}`;
    })
    .join('\n');
}
