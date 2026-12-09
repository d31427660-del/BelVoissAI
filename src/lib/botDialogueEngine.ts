import { AgentModulesConfig, BusinessNiche, CallLog, CallerNotificationConfig } from '../types';
import { NICHE_TEMPLATES } from './mockData';
import { formatCallerTemplate } from './callerNotificationService';

export function isMockCompanyOrTest(name?: string | null): boolean {
  if (!name) return true;
  const lower = name.trim().toLowerCase();
  return (
    lower === 'автошкола "драйв-минск"' ||
    lower === 'автошкола «драйв-минск»' ||
    lower.includes('драйв-минск') ||
    lower.includes('минск-моторс') ||
    lower.includes('дент-престиж') ||
    lower.includes('лофт бьюти') ||
    lower.includes('демо-пример') ||
    lower.includes('(пример)') ||
    lower === 'моя компания' ||
    lower === 'моя компания рб'
  );
}

export interface DialogueContext {
  niche?: BusinessNiche;
  companyName?: string;
  city?: string;
  address?: string;
  phone?: string;
  workingHours?: string;
  pricingAndServices?: string;
  knowledgeBase?: string;
  modulesConfig?: AgentModulesConfig;
  systemPrompt?: string;
  voice?: string;
  warmTransfer?: {
    enabled: boolean;
    targetPhone?: string;
    triggers?: ('human_request' | 'conflict' | 'conflict_or_complaint' | 'complex_query')[];
    whisperMessage?: string;
  };
}

export interface DialogueTurn {
  speaker: 'assistant' | 'user';
  text: string;
}

export const NICHE_QUICK_QUESTIONS: Record<
  BusinessNiche,
  Array<{ label: string; query: string }>
> = {
  driving_school: [
    { label: 'Сколько стоит категория B?', query: 'Сколько стоит полный курс обучения на категорию B и топливо?' },
    { label: 'Есть ли рассрочка?', query: 'Есть ли рассрочка без переплат на обучение?' },
    { label: 'Где классы и автодром?', query: 'По какому адресу находятся учебные классы и автодром?' },
    { label: 'Запишите в вечернюю группу', query: 'Запишите меня в вечернюю группу на 18:30' },
  ],
  auto_service: [
    { label: 'Замена масла — цена?', query: 'Сколько стоит замена моторного масла и фильтра?' },
    { label: 'Диагностика подвески', query: 'Сколько стоит диагностика подвески и куда подъехать?' },
    { label: 'Запишите сегодня на 18:30', query: 'Можно записаться на диагностику сегодня на 18:30?' },
    { label: 'Есть ли карта Халва?', query: 'Принимаете ли вы карты рассрочки Халва и есть ли гарантия?' },
  ],
  medical_clinic: [
    { label: 'Острая боль — примете сегодня?', query: 'Болит зуб, сможете принять сегодня без очереди?' },
    { label: 'Чистка зубов — стоимость?', query: 'Сколько стоит профессиональная чистка зубов ультразвуком и Air-Flow?' },
    { label: 'Работаете по страховке?', query: 'Принимаете ли вы пациентов по полисам Белгосстрах и Ингосстрах?' },
    { label: 'Запишите на завтра утром', query: 'Запишите меня на консультацию к стоматологу на завтра утром' },
  ],
  beauty_salon: [
    { label: 'Сколько стоит стрижка?', query: 'Подскажите цены на стрижку и окрашивание?' },
    { label: 'Запишите на пятницу 18:30', query: 'Есть ли свободное окно к мастеру в пятницу на 18:30?' },
    { label: 'Где находится салон?', query: 'Подскажите точный адрес салона и график работы?' },
    { label: 'Маникюр и уход', query: 'Сколько стоит комплексный маникюр с покрытием?' },
  ],
  custom: [
    { label: 'Сколько стоят услуги?', query: 'Расскажите про ваши основные услуги и цены' },
    { label: 'Где вы находитесь?', query: 'Подскажите ваш адрес и график работы' },
    { label: 'Запишите на завтра', query: 'Можно записаться на завтра в удобное время?' },
    { label: 'Способы оплаты', query: 'Какие способы оплаты и рассрочки у вас есть?' },
  ],
};

export function ensureMandatoryGreetingNotice(greeting: string): string {
  const trimmed = (greeting || '').trim();
  if (!trimmed) {
    return 'Здравствуйте! Вам отвечает голосовой ИИ-ассистент. Разговор записывается. Чтобы переключиться на менеджера, скажите «соедините с менеджером». Чем я могу вам помочь?';
  }

  const hasAiNotice =
    /(?:ии[- ]?(?:ассистент|администратор|помощник)|голосовой\s+(?:ии|робот|бот|помощник|ассистент)|виртуальный\s+(?:помощник|администратор|ассистент)|робот[- ]?помощник)/i.test(
      trimmed
    );
  const hasRecordingNotice = /записыва|запись разговора|подлежит записи/i.test(trimmed);
  const hasManagerNotice =
    /(?:переключ|соедин|позов|перевед|свяж|скажите).*(?:менеджер|оператор|администратор|специалист|человек)/i.test(
      trimmed
    );

  if (hasAiNotice && hasRecordingNotice && hasManagerNotice) {
    return trimmed;
  }

  const missingParts: string[] = [];
  if (!hasAiNotice) {
    missingParts.push('Вам отвечает голосовой ИИ-ассистент.');
  }
  if (!hasRecordingNotice) {
    missingParts.push('Разговор записывается.');
  }
  if (!hasManagerNotice) {
    missingParts.push('Чтобы переключиться на менеджера, скажите «соедините с менеджером».');
  }
  const noticeBlock = missingParts.join(' ');

  // Insert right before the final question sentence so the bot finishes its turn with the question
  const lastSentenceSplit = trimmed.match(/^(.*[.!])\s+([^.!?]+\?)\s*$/s);
  if (lastSentenceSplit) {
    return `${lastSentenceSplit[1]} ${noticeBlock} ${lastSentenceSplit[2]}`;
  }

  const endsWithPunct = /[.!?]$/.test(trimmed);
  return `${trimmed}${endsWithPunct ? '' : '.'} ${noticeBlock}`;
}

export function adaptGreetingForVoice(
  rawGreeting: string,
  voice: string,
  companyName?: string,
  templateCompanyName?: string
): string {
  let result = rawGreeting || 'Здравствуйте! Вам отвечает голосовой ИИ-ассистент. Чем я могу вам помочь?';
  const voiceLabel = voice === 'maxim' ? 'Максим' : 'Анна';

  result = result
    .replace(/(М|м)еня зовут (?:Анна|Дмитрий|Полина|Максим)/g, `$1еня зовут ${voiceLabel}`)
    .replace(
      /(голосовой ИИ-ассистент|ИИ-ассистент|мастер-приёмщик|мастер|администратор|голосовой помощник|специалист)\s+(?:Анна|Дмитрий|Полина|Максим)/gi,
      `$1 ${voiceLabel}`
    );

  const cleanCompany = companyName?.trim() || '';
  if (cleanCompany) {
    if (templateCompanyName && templateCompanyName.trim() && cleanCompany !== templateCompanyName) {
      result = result.replace(templateCompanyName.trim(), cleanCompany);
    } else if (/Вас приветствует (?:наша )?компания\./i.test(result)) {
      result = result.replace(/Вас приветствует (?:наша )?компания\./i, `Вас приветствует компания «${cleanCompany}».`);
    }
  }
  return ensureMandatoryGreetingNotice(result);
}

/**
 * Intelligent dialogue engine for Voxi.by phone bot simulation.
 * Returns natural, context-aware Russian responses tailored to the business niche, pricing, and conversation history.
 */
export function generateBotReply(
  query: string,
  context: DialogueContext,
  history: DialogueTurn[] = []
): string {
  const q = query.trim().toLowerCase();
  const niche = context.niche || 'driving_school';
  const template = NICHE_TEMPLATES[niche] || NICHE_TEMPLATES.driving_school;

  const company = context.companyName || template.companyName || 'Voxi AI';
  const address = context.address || template.address || 'г. Минск, ул. Сурганова, 24';
  const hours = context.workingHours || template.workingHours || 'Пн-Пт с 09:00 до 20:00';
  const pricing = context.pricingAndServices || template.pricingAndServices || '';
  const isMale = context.voice === 'maxim' || context.voice === 'dmitry';

  const lastAssistantMsg =
    [...history].reverse().find((h) => h.speaker === 'assistant')?.text?.toLowerCase() || '';
  const botAskedForDetails =
    /(?:ваше имя|чьё имя|как к вам|номер телефона|контактный номер|марку|госномер)/.test(lastAssistantMsg);
  const botOfferedSlot =
    /(?:записать вас|закрепить|забронировать|какое время|свободно окно|свободно в|оформить заявку)/.test(
      lastAssistantMsg
    );

  // 0.1 Warm Handoff / Transfer check
  if (context.warmTransfer?.enabled !== false) {
    const transfer = detectWarmTransferRequest(q, context.warmTransfer?.triggers);
    if (transfer.isTransferRequested) {
      return `[WARM_TRANSFER_TRIGGERED:${transfer.reason}] Перевожу вас на старшего администратора, секунду...`;
    }
  }

  // 0.2 Explicit cancellation or rescheduling of an existing appointment
  if (
    /(?:отмен\w*|перенес\w*)\s*(?:мо[юй]\s+|пожалуйста\s+)?(?:запис\w*|брон\w*|визит|прием|приём)|не\s+смогу\s+(?:прийти|подъехать|приехать|быть)/i.test(
      q
    )
  ) {
    return `${isMale ? 'Понял' : 'Поняла'} вас, отмену записи ${isMale ? 'зафиксировал' : 'зафиксировала'} и ${isMale ? 'передал' : 'передала'} администратору «${company}». Подскажите, подобрать для вас другое удобное время на этой неделе?`;
  }

  // 0.3 Goodbyes, gratitude & polite refusals (evaluated BEFORE slot confirmation so "до свидания" / "благодарю" never trigger "да"!)
  const hasActiveBookingOrQuestion =
    /(?:цен|стоим|скольк|прайс|тариф|адрес|где|график|режим|запиш|забронир|свободн|окно|рассрочк|халв)/i.test(
      q
    ) && !/(?:не\s+надо|не\s+нужно|отмен)/i.test(q);

  if (
    !hasActiveBookingOrQuestion &&
    /(?:до\s+свидания|всего\s+доброго|хорошего\s+дня|благодар\w*|спасибо|(?:^|[^а-яё])пока(?:$|[^а-яё])|(?:^|[^а-яё])(?:нет,?\s*)?не\s+(?:надо|нужно)(?:$|[^а-яё])|я\s+передумал)/i.test(
      q
    )
  ) {
    return `Спасибо за звонок в «${company}»! Если появятся вопросы — мы всегда на связи. Хорошего вам дня, до свидания!`;
  }

  // 1. Pure Greetings & Audio / Mic check (only when the utterance doesn't also ask a substantive question)
  const hasGreeting =
    q.includes('привет') ||
    q.includes('здравствуй') ||
    q.includes('добрый день') ||
    q.includes('доброе утро') ||
    q.includes('добрый вечер') ||
    q.includes('алло') ||
    q.includes('ало') ||
    q.includes('слышно') ||
    q.includes('кто это') ||
    q.includes('вы кто');

  const hasSubstantiveIntent =
    /цен|стоим|скольк|прайс|тариф|расценк|рубл|byn|оплат|где|адрес|находит|метро|проезд|доехать|район|улиц|график|режим|выходн|суббот|воскресен|работаете|круглосуточ|ночью|открыт|закрыв|когда|начина|запис|забронир|свободн|окно|время|завтра|сегодня|вечер|утр|прийти|подъехать|приехать|рассрочк|частям|кредит|халв|магнит|картой|медкомисс|справк|автодром|гаи|машин|инструктор|вождени|масл|фильтр|тормоз|колодк|педал|подвеск|стук|диагностик|боль|остр|срочн|удален|зуб|кариес|имплант|услуг|категори|стрижк|маникюр|чистк|лечен/i.test(
      q
    );

  if (hasGreeting && !hasSubstantiveIntent && !botAskedForDetails) {
    return `Здравствуйте! Компания ${company}, меня отлично слышно. Чем могу вам помочь? Подсказать по ценам или записать на свободное время?`;
  }

  // 1.5 Multi-turn contact capture (caller provides name, phone +375, or car details after bot asks)
  const hasPhone =
    /(?:\+?375|8\s*0)?\s*\(?(?:17|25|29|33|44)\)?[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}/.test(q);
  const nameIntroMatch = query
    .trim()
    .match(/(?:меня зовут|зовут меня|мое имя|моё имя|на имя)\s+([А-ЯЁа-яё]{2,}(?:\s+[А-ЯЁа-яё]{2,})?)/i);
  const isShortDetailAnswer =
    botAskedForDetails &&
    !q.includes('?') &&
    query.trim().split(/\s+/).length <= 6 &&
    !/^(?:нет|не\s+знаю|подумаю)/i.test(q);

  if (
    (nameIntroMatch || hasPhone || isShortDetailAnswer) &&
    !/(?:цен|стоим|скольк|прайс|где|адрес|график)/i.test(q)
  ) {
    const rawName = nameIntroMatch ? nameIntroMatch[1].trim().split(/\s+/)[0] : '';
    const politeName = rawName ? `, ${rawName[0].toUpperCase()}${rawName.slice(1)}` : '';
    const shortAddr = address.split('(')[0].trim();
    return `Отлично${politeName}! Я ${isMale ? 'зафиксировал' : 'зафиксировала'} ваши контактные данные для записи в «${company}» и ${isMale ? 'отправил' : 'отправила'} SMS-визитку с адресом (${shortAddr}). Будем рады видеть вас!`;
  }

  // 2. Pricing & Cost questions (dynamically reads user's configured pricingAndServices!)
  if (
    q.includes('цен') ||
    q.includes('стоим') ||
    q.includes('скольк') ||
    q.includes('прайс') ||
    q.includes('тариф') ||
    q.includes('расценк') ||
    q.includes('рубл') ||
    q.includes('byn') ||
    q.includes('оплат')
  ) {
    const cleanLines = pricing
      .split('\n')
      .map((line) => line.replace(/^\s*\d+[.)]\s*/, '').trim())
      .filter(
        (line) =>
          line.length > 4 &&
          !line.startsWith('Внесите перечень') &&
          !line.startsWith('Способы оплаты:') &&
          !line.startsWith('Условия оплаты:')
      );

    if (cleanLines.length > 0) {
      const queryWords = q
        .replace(/[^а-яёa-z0-9\s]/gi, ' ')
        .split(/\s+/)
        .filter(
          (w) =>
            w.length >= 4 &&
            !['сколько', 'стоит', 'стоят', 'цена', 'цены', 'прайс', 'подскажите', 'услуга', 'услуги'].includes(w)
        );

      const matchedLines =
        queryWords.length > 0
          ? cleanLines.filter((line) => {
              const lowerLine = line.toLowerCase();
              return queryWords.some((stem) => lowerLine.includes(stem.slice(0, 4)));
            })
          : [];

      const picked = (matchedLines.length > 0 ? matchedLines.slice(0, 2) : cleanLines.slice(0, 2))
        .map((line) => line.replace(/\bBYN\b/gi, 'белорусских рублей').replace(/\.$/, ''))
        .join('. ');

      return `Сориентирую по стоимости в «${company}»: ${picked}. Записать вас на удобное время?`;
    }

    if (niche === 'driving_school') {
      return `Полный курс обучения на категорию B стоит 1050 белорусских рублей. Теория и 50 часов вождения. Также действует рассрочка на 4 платежа. Записать вас на вводное собрание?`;
    }
    if (niche === 'auto_service') {
      return `Диагностика подвески стоит 35 рублей, но при ремонте у нас она бесплатная! Замена моторного масла — 35 рублей. Какая услуга вас интересует?`;
    }
    if (niche === 'medical_clinic') {
      return `Первичная консультация врача стоит 35 белорусских рублей, комплексная гигиена Air-Flow — 160 рублей. Подсказать по другим процедурам?`;
    }
    if (niche === 'beauty_salon') {
      return `Мужская стрижка — 55 рублей, женская модельная стрижка — от 70 рублей, маникюр с покрытием — 65 рублей. На какую услугу вас записать?`;
    }
    return `Уточните, пожалуйста, какая именно услуга в «${company}» вас интересует, и я сразу назову точную стоимость!`;
  }

  // 3. Location, address, how to get there
  if (
    q.includes('где') ||
    q.includes('адрес') ||
    q.includes('находит') ||
    q.includes('метро') ||
    q.includes('проезд') ||
    q.includes('доехать') ||
    q.includes('район') ||
    q.includes('улиц')
  ) {
    return `Мы находимся по адресу: ${address}. График работы: ${hours}. Вам удобно подъехать сегодня или подсказать ориентир?`;
  }

  // 4. Course / group start dates & Working hours
  if (
    niche === 'driving_school' &&
    /(?:когда\s+начина|старт\w*\s+(?:групп|обучен)|ближайш\w*\s+(?:групп|набор)|набор\s+в\s+групп)/i.test(q)
  ) {
    const shortAddr = address.split('(')[0].trim();
    return `Новые утренние и вечерние группы в «${company}» стартуют каждую неделю! Ближайшая вечерняя группа начинает занятия в понедельник в 18:30 (${shortAddr}). Забронировать для вас место?`;
  }

  if (
    q.includes('график') ||
    q.includes('режим') ||
    q.includes('до скольк') ||
    q.includes('со скольк') ||
    q.includes('выходн') ||
    q.includes('суббот') ||
    q.includes('воскресен') ||
    q.includes('работаете') ||
    q.includes('круглосуточ') ||
    q.includes('ночью') ||
    q.includes('открыт') ||
    q.includes('закрыв')
  ) {
    return `Наш график работы: ${hours}. Принимаем по предварительной записи. Подсказать свободные окна на сегодня или завтра?`;
  }

  // 5. Domain-specific technical & medical questions (checked before generic "приехать" so symptoms get accurate answers!)
  if (niche === 'driving_school') {
    if (q.includes('медкомисс') || q.includes('справк') || q.includes('поликлиник')) {
      return `Медкомиссию можно пройти в 24-й поликлинике спецмедосмотров на Филимонова 53. Мы выдаем официальное направление от автошколы!`;
    }
    if (q.includes('автодром') || q.includes('гаи') || q.includes('машин') || q.includes('автопарк')) {
      return `У нас новые Volkswagen Polo и Renault Sandero на механике и автомате. Автодром возле метро Восток, а сдачу в ГАИ организуем на наших же машинах.`;
    }
    if (q.includes('инструктор') || q.includes('вождени')) {
      return `Все инструкторы с опытом более 8 лет, вежливые и спокойные. Вождение проходит в удобное для вас время. Оформить заявку?`;
    }
  }

  if (niche === 'auto_service') {
    if (/(?:тормоз\w*|колодк\w*|педал\w*|суппорт\w*)/i.test(q)) {
      const shortAddr = address.split('(')[0].trim();
      return `Неисправность тормозов лучше осмотреть сразу! Замена тормозных колодок стоит от 45 белорусских рублей, диагностика при ремонте бесплатна. Сегодня свободно окно в 17:30 и 18:30 (${shortAddr}) — записать вас?`;
    }
    if (/(?:масл\w*|фильтр\w*|(?:^|[^а-яё])то(?:-[123])?(?:$|[^а-яё]))/i.test(q) && !q.includes('запис')) {
      return `Замена масла занимает около 40 минут и стоит от 35 белорусских рублей. Масла и оригинальные фильтры есть в наличии на складе. Записать вас на сегодня?`;
    }
    if ((q.includes('подвеск') || q.includes('стук') || q.includes('стучит')) && !q.includes('запис')) {
      return `Мастер проверит ходовую на вибростенде и осмотрит узлы на подъемнике. Если остаетесь на ремонт — диагностика бесплатно! Когда вам удобно приехать?`;
    }
  }

  if (niche === 'medical_clinic') {
    if (q.includes('боль') || q.includes('остр') || q.includes('срочн')) {
      return `С острой болью мы принимаем пациентов вне очереди в течение часа! Приезжайте по адресу ${address}, доктор готов принять вас.`;
    }
    if (/(?:удален\w*|мудрост\w*|кариес\w*|пломб\w*|имплант\w*|коронк\w*|чистк\w*)/i.test(q) && !q.includes('запис')) {
      return `Да, в «${company}» выполняем это лечение под современной безболезненной анестезией. Первичный осмотр врача и план лечения — 35 белорусских рублей (при лечении бесплатно). Подобрать удобное окно к врачу на сегодня или завтра?`;
    }
  }

  // 6. Booking, appointment requests & Live Slot Availability check
  if (
    q.includes('запис') ||
    q.includes('забронир') ||
    q.includes('свободн') ||
    q.includes('окно') ||
    q.includes('время') ||
    q.includes('завтра') ||
    q.includes('сегодня') ||
    q.includes('вечер') ||
    q.includes('утр') ||
    q.includes('прийти') ||
    q.includes('подъехать') ||
    q.includes('приехать')
  ) {
    const shortAddr = address.split('(')[0].trim();

    // Two-Way Live Conflict check (Live Function Calling simulation)
    if (q.includes('18:00') || q.includes('12:00') || q.includes('16:00')) {
      return `Сверяюсь с онлайн-календарем: на это время окно уже занято другим клиентом. Но прямо на эту же дату свободно в 17:30 или в 18:30 (${shortAddr}). Какое время закрепить за вами?`;
    }

    if (niche === 'auto_service') {
      return `${isMale ? 'Проверил' : 'Проверила'} онлайн-запись: на завтра у мастера свободно окно в 11:30 и 18:30 (${shortAddr}). Какое время вам удобнее забронировать?`;
    }
    if (niche === 'beauty_salon') {
      return `В системе онлайн-записи свободно окно к топ-мастеру на 14:00 и 18:30 (${shortAddr}). На какое время вас зафиксировать?`;
    }
    if (niche === 'driving_school') {
      return `Ближайшая вечерняя группа стартует в понедельник в 18:30 по адресу ${shortAddr}. Подскажите ваше имя, и я отправлю вам бронь места в SMS!`;
    }
    if (niche === 'medical_clinic') {
      return `Доктор принимает сегодня в 17:00, а также есть свободное окно завтра в 10:30 (${shortAddr}). На какое время вас записать?`;
    }
    return `На завтра свободно окно в 11:30 и 16:30 по адресу ${shortAddr}. Назовите ваше имя и удобное время, я сразу внесу вас в график!`;
  }

  // 7. Strict Word-Boundary Agreement & Slot Confirmation
  const hasExplicitSlotTime = /\b(?:18:30|17:30|11:30|14:00|16:30|17:00|10:30|09:30)\b/.test(q);
  const hasExplicitBookingVerb = /(?:^|[^а-яё])(?:запишите|записывайте|забронируйте|бронируйте)(?:$|[^а-яё])/i.test(q);
  const hasStrictAgreementWord =
    /(?:^|[^а-яё])(?:да|ага|угу|конечно|согласен|согласна|подходит|договорились|хорошо|давайте|давай)(?:$|[^а-яё])/i.test(
      q
    );
  const hasNegation = /(?:^|[^а-яё])(?:нет|не\s+надо|не\s+нужно|отмен\w*)(?:$|[^а-яё])/i.test(q);

  if (
    !hasNegation &&
    (hasExplicitSlotTime || hasExplicitBookingVerb || (hasStrictAgreementWord && (botOfferedSlot || !q.includes('?'))))
  ) {
    const sentVerb = isMale ? 'отправил' : 'отправила';
    const notifiedVerb = isMale ? 'уведомил' : 'уведомила';
    return `Отлично! Слот подтверждён и зафиксирован в системе онлайн-записи. Я ${sentVerb} вам SMS-визитку со схемой проезда и ${notifiedVerb} дежурного специалиста. Будем рады видеть вас в ${company}!`;
  }

  // 8. Installments & payment methods
  if (
    q.includes('рассрочк') ||
    q.includes('частям') ||
    q.includes('кредит') ||
    q.includes('халв') ||
    q.includes('магнит') ||
    q.includes('картой')
  ) {
    return `Да, у нас действует честная беспроцентная рассрочка без переплат! Можно оплачивать картами рассрочки либо равными частями на весь период.`;
  }

  // 9. Grounding in user's custom Knowledge Base (FAQ, warranties, documents, policies)
  const kbRaw = context.knowledgeBase || template.knowledgeBase || '';
  if (kbRaw.trim()) {
    const kbLines = kbRaw
      .split('\n')
      .map((l) => l.replace(/^\s*(?:[-•*]|\d+[.)])\s*/, '').trim())
      .filter((l) => l.length > 6 && !l.startsWith('Внесите ответы'));

    const queryStems = q
      .replace(/[^а-яёa-z0-9\s]/gi, ' ')
      .split(/\s+/)
      .filter(
        (w) =>
          w.length >= 4 &&
          !['подскажите', 'скажите', 'можно', 'какой', 'какая', 'какие', 'каковы', 'сколько', 'стоят', 'стоит'].includes(w)
      );

    if (queryStems.length > 0) {
      const matchedLine = kbLines.find((line) => {
        const lower = line.toLowerCase();
        return queryStems.some((stem) => lower.includes(stem.slice(0, 4)));
      });

      if (matchedLine) {
        return `${matchedLine.replace(/[.]+$/, '')}. Подсказать вам что-то ещё или записать на удобное время?`;
      }
    }
  }

  // 10. Default contextual helpful reply
  return `Спасибо за вопрос! Компания «${company}» с радостью поможет. Уточните, пожалуйста: вас интересует расчет точной стоимости, адрес филиала или свободное время для записи?`;
}

/**
 * Requests a live neural reply from YandexGPT Lite via /api/chat,
 * with automatic zero-downtime fallback to generateBotReply().
 */
export async function requestBotReply(
  query: string,
  context: DialogueContext,
  history: DialogueTurn[] = [],
  signal?: AbortSignal
): Promise<{ reply: string; provider: 'yandexgpt-lite' | 'local-fallback'}> {
  const localController = new AbortController();
  const timer = setTimeout(() => localController.abort(), 4500);
  const onParentAbort = () => localController.abort();

  if (signal) {
    if (signal.aborted) {
      localController.abort();
    } else {
      signal.addEventListener('abort', onParentAbort, { once: true });
    }
  }

  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'dialogue',
        query,
        history: history.slice(-8),
        context,
      }),
      signal: localController.signal,
    });

    if (response.ok) {
      const data = await response.json();
      if (data?.reply && typeof data.reply === 'string') {
        return {
          reply: data.reply.trim(),
          provider: 'yandexgpt-lite',
        };
      }
    }
  } catch (err: any) {
    if (signal?.aborted) {
      throw err;
    }
  } finally {
    clearTimeout(timer);
    if (signal) {
      signal.removeEventListener('abort', onParentAbort);
    }
  }

  return {
    reply: generateBotReply(query, context, history),
    provider: 'local-fallback',
  };
}

/**
 * Generates or improves a phone receptionist system prompt via YandexGPT Lite (/api/chat).
 */
export async function requestAiPromptImprovement(
  context: DialogueContext
): Promise<{ systemPrompt: string; provider: 'yandexgpt-lite' } | null> {
  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'generate_prompt',
        context,
      }),
    });

    if (!response.ok) return null;
    const data = await response.json();
    if (data?.systemPrompt && typeof data.systemPrompt === 'string') {
      return {
        systemPrompt: data.systemPrompt.trim(),
        provider: 'yandexgpt-lite',
      };
    }
    return null;
  } catch {
    return null;
  }
}

interface ParsedPriceItem {
  name: string;
  price: number | null;
}

const SERVICE_MATCH_STOP_WORDS = new Set([
  'запишите', 'записать', 'запись', 'забронируйте', 'бронируйте', 'меня', 'мне', 'нас', 'можно',
  'хочу', 'нужно', 'надо', 'пожалуйста', 'завтра', 'сегодня', 'послезавтра', 'утром', 'вечером',
  'днем', 'время', 'свободное', 'окно', 'сколько', 'стоит', 'стоят', 'стоимость', 'цена', 'цены',
  'прайс', 'тариф', 'белорусских', 'рублей', 'рубля', 'рубль', 'руб', 'бел', 'byn', 'телефон',
  'номер', 'зовут', 'имя', 'здравствуйте', 'добрый', 'день', 'вечер', 'утро', 'алло', 'ало',
  'компания', 'услуга', 'услуги', 'подскажите', 'скажите', 'какая', 'какие', 'какой',
]);

function normalizeMatchTokens(text: string): string[] {
  return (text.toLowerCase().replace(/ё/g, 'е').match(/[а-яa-z0-9]{3,}/g) || []).filter(
    (w) => !SERVICE_MATCH_STOP_WORDS.has(w) && !/^\d+$/.test(w)
  );
}

function tokensMatchStem(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length < 4 || b.length < 4) return false;
  return a.slice(0, 4) === b.slice(0, 4);
}

function parseConfiguredPriceList(pricingRaw?: string): ParsedPriceItem[] {
  if (!pricingRaw?.trim()) return [];
  const items: ParsedPriceItem[] = [];
  for (const rawLine of pricingRaw.split('\n')) {
    const cleaned = rawLine.replace(/^\s*(?:[-•*]|\d+[.)])\s*/, '').trim();
    if (
      cleaned.length < 3 ||
      cleaned.startsWith('Внесите перечень') ||
      cleaned.startsWith('Способы оплаты:') ||
      cleaned.startsWith('Условия оплаты:')
    ) {
      continue;
    }
    const priceMatch = cleaned.match(
      /^(.*\S)\s*(?::|—|–|\s-\s)\s*(?:от\s*)?(\d+(?:[.,]\d+)?)\s*(?:BYN|бел\.?\s*руб[а-я.]*|руб[а-я.]*|р\.?)?\s*\.?\s*$/i
    );
    if (priceMatch) {
      const parsedNum = parseFloat(priceMatch[2].replace(',', '.'));
      items.push({
        name: priceMatch[1].trim(),
        price: Number.isFinite(parsedNum) ? parsedNum : null,
      });
      continue;
    }
    const trailingNumMatch = cleaned.match(
      /^(.*\S)\s+(?:от\s*)?(\d+(?:[.,]\d+)?)\s*(?:BYN|бел\.?\s*руб[а-я.]*|руб[а-я.]*)\s*\.?\s*$/i
    );
    if (trailingNumMatch) {
      const parsedNum = parseFloat(trailingNumMatch[2].replace(',', '.'));
      items.push({
        name: trailingNumMatch[1].replace(/[:—–-]\s*$/, '').trim(),
        price: Number.isFinite(parsedNum) ? parsedNum : null,
      });
      continue;
    }
    items.push({ name: cleaned.replace(/\.$/, ''), price: null });
  }
  return items;
}

function extractSpokenBookedServicePhrase(bookingTurnText?: string): string | null {
  if (!bookingTurnText) return null;
  const regex = /\bна\s+([а-яёa-z0-9][а-яёa-z0-9\s"«»-]{2,55})/gi;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(bookingTurnText)) !== null) {
    const rawCandidate = m[1]
      .replace(
        /\s*(?:[,.!?;]|(?:\bна\s+)?(?:сегодня|завтра|послезавтра|понедельник|вторник|сред[ауе]|четверг|пятниц[ауе]|суббот[ауе]|воскресень[ея]|утром|вечером|днем|днём)|(?:\bв|\bк)\s+\d{1,2}[:.]\d{2}|\bменя\s+зовут|\bзовут\s+меня|\bмо[её]\s+имя|\bтелефон|\bномер).*$/i,
        ''
      )
      .trim();
    if (!rawCandidate || rawCandidate.length < 3) continue;
    if (
      /^(?:сегодня|завтра|послезавтра|понедельник|вторник|сред[ауе]|четверг|пятниц[ауе]|суббот[ауе]|воскресень[ея]|утро|вечер|день|выходн\w*|эт[уо]\s+недел\w*|недел\w*|имя\b|\d{1,2}(?:[:.]\d{2})?\b)/i.test(
        rawCandidate
      )
    ) {
      continue;
    }
    return rawCandidate[0].toUpperCase() + rawCandidate.slice(1);
  }
  return null;
}

/**
 * Converts a completed live voice/text test call into a structured CallLog entry
 * so the user immediately sees their test call in «Журнал звонков» and analytics.
 */
export function createCallLogFromDialogue(params: {
  niche: BusinessNiche;
  companyName?: string;
  address?: string;
  phone?: string;
  transferPhone?: string;
  pricingAndServices?: string;
  durationSeconds: number;
  messages: Array<{ speaker: 'assistant' | 'user'; text: string; time: string }>;
  callerNotification?: CallerNotificationConfig;
}): CallLog | null {
  const {
    niche,
    companyName,
    address,
    phone,
    transferPhone,
    pricingAndServices,
    durationSeconds,
    messages,
    callerNotification,
  } = params;
  const userMessages = messages.filter((m) => m.speaker === 'user');
  if (userMessages.length === 0) return null;

  const tmpl = NICHE_TEMPLATES[niche] || NICHE_TEMPLATES.driving_school;
  const combinedUserText = userMessages.map((m) => m.text).join(' ').toLowerCase();

  // Warm Transfer detection across dialogue turns
  const transferTriggered = userMessages.map((m) => detectWarmTransferRequest(m.text)).find((r) => r.isTransferRequested);

  const isCancellation =
    /(?:отмен\w*|перенес\w*)\s*(?:мо[юй]\s+|пожалуйста\s+)?(?:запис\w*|брон\w*|визит|прием|приём)|не\s+смогу\s+(?:прийти|подъехать|приехать|быть)/i.test(
      combinedUserText
    );

  const isHoursOnlyQuestion =
    /(?:работаете|открыт\w*|закрыв\w*|до\s+скольк|со\s+скольк|график|режим)/i.test(combinedUserText) &&
    !/(?:запиш|запис|бронир|забронир|окно|свободн|прийти|подъехать|приехать)/i.test(combinedUserText);

  const botConfirmedBooking = messages.some(
    (m) => m.speaker === 'assistant' && /(?:слот подтверждён|зафиксировал|зафиксировала|записал|записала)/i.test(m.text)
  );

  const isLeadCaptured =
    !transferTriggered &&
    !isCancellation &&
    !isHoursOnlyQuestion &&
    (botConfirmedBooking ||
      /(?:запиш|запис|бронир|забронир|\b(?:18:30|17:30|11:30|14:00|16:30|17:00|09:30|10:00|10:30)\b|(?:^|[^а-яё])(?:согласен|согласна|подходит|записывайте|бронируйте)(?:$|[^а-яё]))/i.test(
        combinedUserText
      ));

  const timeMatch = combinedUserText.match(/\b([01]?\d|2[0-3]):[0-5]\d\b/);
  const preferredTime = timeMatch ? timeMatch[0] : isLeadCaptured ? '18:30' : undefined;
  const weekdayMatch = combinedUserText.match(
    /(понедельник|вторник|сред[ауе]|четверг|пятниц[ауе]|суббот[ауе]|воскресень[ея])/i
  );
  const weekdayLabelMap: Record<string, string> = {
    понедельник: 'Понедельник',
    вторник: 'Вторник',
    среда: 'Среда',
    среду: 'Среда',
    среде: 'Среда',
    четверг: 'Четверг',
    пятница: 'Пятница',
    пятницу: 'Пятница',
    пятнице: 'Пятница',
    суббота: 'Суббота',
    субботу: 'Суббота',
    субботе: 'Суббота',
    воскресенье: 'Воскресенье',
    воскресенья: 'Воскресенье',
  };
  const matchedWeekday = weekdayMatch ? weekdayLabelMap[weekdayMatch[1].toLowerCase()] : undefined;

  const preferredDateOnly = combinedUserText.includes('сегодня')
    ? 'Сегодня'
    : combinedUserText.includes('послезавтра')
    ? 'Послезавтра'
    : combinedUserText.includes('завтра')
    ? 'Завтра'
    : matchedWeekday
    ? matchedWeekday
    : isLeadCaptured
    ? 'Ближайшее окно'
    : undefined;

  const preferredDate = preferredDateOnly
    ? preferredDateOnly === 'Ближайшее окно'
      ? `Ближайшее окно${preferredTime ? ` (${preferredTime})` : ''}`
      : `${preferredDateOnly}${preferredTime ? `, ${preferredTime}` : ''}`
    : undefined;

  const fullText = userMessages.map((m) => m.text).join(' ');
  const directNameMatch = fullText.match(
    /(?:меня зовут|зовут меня|мое имя|моё имя|на имя)\s+([А-ЯЁа-яё]{2,}(?:\s+[А-ЯЁа-яё]{2,})?)/i
  );

  const STOP_NAME_WORDS = new Set([
    'на', 'меня', 'нас', 'пожалуйста', 'в', 'во', 'к', 'ко', 'сегодня', 'завтра', 'послезавтра',
    'утром', 'вечером', 'днем', 'вечернюю', 'утреннюю', 'группу', 'прием', 'приём', 'тоже', 'также',
    'только', 'сейчас', 'быстрее', 'дежурного', 'специалиста', 'автошкола', 'сто', 'клиника', 'салон',
    'сколько', 'дорого', 'просто', 'категорию', 'диагностику', 'консультацию'
  ]);

  let extractedName: string | null = null;
  if (directNameMatch) {
    const candidate = directNameMatch[1].trim();
    const firstWord = candidate.split(/\s+/)[0].toLowerCase();
    if (!STOP_NAME_WORDS.has(firstWord) && candidate.length >= 2) {
      extractedName = candidate;
    }
  }

  if (!extractedName) {
    const bookingNameMatch = fullText.match(/(?:запишите|записать)\s+([А-ЯЁа-яё]+(?:\s+[А-ЯЁа-яё]+)?)/i);
    if (bookingNameMatch) {
      const candidate = bookingNameMatch[1].trim();
      const firstWord = candidate.split(/\s+/)[0].toLowerCase();
      if (!STOP_NAME_WORDS.has(firstWord) && candidate.length >= 2) {
        extractedName = candidate;
      }
    }
  }

  const finalCallerName = extractedName || 'Тестовый звонок (Вы)';

  // Поиск белорусского телефонного номера (+375, 80 или локальный код оператора 17, 25, 29, 33, 44)
  const phoneMatch = combinedUserText.match(
    /(?:\+?375|8\s*0)?\s*\(?(17|25|29|33|44)\)?[\s-]?(\d{3})[\s-]?(\d{2})[\s-]?(\d{2})/
  );
  const extractedPhone = phoneMatch
    ? `+375 (${phoneMatch[1]}) ${phoneMatch[2]}-${phoneMatch[3]}-${phoneMatch[4]}`
    : '+375 (29) 000-00-00 (Тест)';

  const substantiveQuestion =
    userMessages.find((m) => !/^(?:алло|ало|здравствуйте|добрый\s+\w+|привет|меня\s+слышно)[.!?\s]*$/i.test(m.text.trim()))
      ?.text || userMessages[0].text;

  // Подбор реальной услуги и цены из прайс-листа компании (с приоритетом реплики записи)
  const configuredPriceItems = parseConfiguredPriceList(pricingAndServices);
  const bookingTurn = [...userMessages]
    .reverse()
    .find((m) => /(?:запиш|запис|бронир|забронир|хочу\s+на|можно\s+на|подъехать\s+на|приехать\s+на)/i.test(m.text));
  const bookingTokens = bookingTurn ? normalizeMatchTokens(bookingTurn.text) : [];
  const allUserTokens = normalizeMatchTokens(combinedUserText);
  const assistantCombined = messages
    .filter((m) => m.speaker === 'assistant')
    .map((m) => m.text)
    .join(' ');
  const assistantTokens = normalizeMatchTokens(assistantCombined);

  let matchedItem: ParsedPriceItem | null = null;
  let bestScore = 0;
  for (const item of configuredPriceItems) {
    const itemTokens = normalizeMatchTokens(item.name);
    if (itemTokens.length === 0) continue;
    let score = 0;
    for (const iTok of itemTokens) {
      if (bookingTokens.some((bTok) => tokensMatchStem(iTok, bTok))) score += 4;
      if (allUserTokens.some((uTok) => tokensMatchStem(iTok, uTok))) score += 2;
      if (assistantTokens.some((aTok) => tokensMatchStem(iTok, aTok))) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      matchedItem = item;
    }
  }

  let quotedAssistantPrice: number | null = null;
  const assistantPriceMatch = assistantCombined.match(
    /(?:стоит|стоимость|цена|составит|обойдется|обойдётся|:\s*)\s*(?:от\s*|около\s*)?(\d+(?:[.,]\d+)?)\s*(?:BYN|белорусских\s+руб[а-я.]*|бел\.?\s*руб[а-я.]*|руб[а-я.]*)/i
  );
  if (assistantPriceMatch) {
    const num = parseFloat(assistantPriceMatch[1].replace(',', '.'));
    if (Number.isFinite(num) && num > 0) {
      quotedAssistantPrice = num;
    }
  }

  const singleConfiguredPrice =
    configuredPriceItems.length === 1 && configuredPriceItems[0].price !== null
      ? configuredPriceItems[0].price
      : null;

  const resolvedLeadPrice =
    matchedItem?.price ?? quotedAssistantPrice ?? singleConfiguredPrice ?? tmpl.defaultAvgCheck;
  const dealValueByn = isLeadCaptured ? resolvedLeadPrice : 0;

  const spokenServicePhrase = extractSpokenBookedServicePhrase(bookingTurn?.text);
  const resolvedServiceLabel =
    matchedItem?.name || spokenServicePhrase || substantiveQuestion.slice(0, 70);

  const safeDuration = Math.max(durationSeconds, messages.length * 6);
  const mins = Math.floor(safeDuration / 60);
  const secs = String(safeDuration % 60).padStart(2, '0');

  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const timestamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(
    now.getHours()
  )}:${pad(now.getMinutes())}`;
  const isNegative = /жалоб|плох|претензи|дорог|не надо|ужас|ошибк|верните|отмените|груб|хам/.test(combinedUserText);
  const isPositive = !isNegative && (isLeadCaptured || /спасибо|супер|отлично|запиш|подходит|договорились|буду|давайте|удобно|хорошо|благодар/.test(combinedUserText));
  const sentiment: 'positive' | 'neutral' | 'negative' = isNegative ? 'negative' : isPositive ? 'positive' : 'neutral';

  const tags: string[] = [];
  if (transferTriggered) {
    tags.push('Перевод', transferTriggered.reason === 'conflict' ? 'Претензия' : 'Оператор');
  } else if (isCancellation) {
    tags.push('Отмена / перенос');
  } else if (isLeadCaptured) {
    tags.push('Запись');
  } else {
    tags.push('Консультация');
  }

  if (/цена|стоимост|прайс|тариф|рубл|byn|сколько/.test(combinedUserText)) {
    tags.push('Прайс-лист');
  }
  if (/рассрочк|халва|карт.*покупок|частями/.test(combinedUserText)) {
    tags.push('Рассрочка');
  }
  if (/срочн|сегодня|быстр|сейчас/.test(combinedUserText)) {
    tags.push('Срочно');
  }
  if (niche === 'driving_school') tags.push('Автошкола');
  else if (niche === 'auto_service') tags.push('СТО');
  else if (niche === 'medical_clinic') tags.push('Клиника');
  else if (niche === 'beauty_salon') tags.push('Салон красоты');

  const oneSentenceSummary = transferTriggered
    ? `Вызов переведён сотруднику: ${transferTriggered.triggerPhrase}. Сводка передана дежурному персоналу.`
    : isCancellation
    ? `Клиент обратился для отмены или переноса ранее созданной записи.`
    : isLeadCaptured
    ? `Клиент ${finalCallerName} успешно записан на ${preferredDate || 'согласованное время'}.`
    : `Консультация клиента по услугам и прайс-листу компании.`;

  const followUpSent = isLeadCaptured;
  const followUpChannel: 'sms' | 'telegram' = 'sms';
  const followUpText = isLeadCaptured
    ? `Здравствуйте, ${finalCallerName}! Ваша запись подтверждена: ${preferredDate || 'согласованное время'}. Адрес: ${address || tmpl.address}. Ждём вас!`
    : undefined;

  const callerFollowUpSent = isLeadCaptured && callerNotification?.isEnabled !== false;
  const callerFollowUpChannel = callerNotification?.channel || 'sms';
  const callerFollowUpText = callerFollowUpSent
    ? formatCallerTemplate(callerNotification?.template || '', {
        clientName: finalCallerName,
        companyName: companyName || tmpl.companyName,
        service: resolvedServiceLabel.slice(0, 50),
        date: preferredDateOnly,
        time: preferredTime,
        address: address || tmpl.address,
        contactPhone: extractedPhone.replace(' (Тест)', '')
      })
    : undefined;

  const finalStatus: CallLog['status'] =
    transferTriggered
    ? 'forwarded'
    : isLeadCaptured
    ? 'lead_captured'
    : 'consultation';

  // Тестовые звонки в браузере бесплатны и не списываются с баланса (совпадает с db.php)
  const finalCostByn = 0;

  return {
    id: `call-live-${Date.now()}`,
    isTest: true,
    niche,
    callerNumber: extractedPhone,
    callerName: finalCallerName,
    timestamp,
    durationSeconds: safeDuration,
    audioDuration: `${mins}:${secs}`,
    costByn: finalCostByn,
    status: finalStatus,
    dealValueByn,
    summary: oneSentenceSummary,
    sentiment: sentiment,
    tags,
    followUpSent,
    followUpChannel,
    followUpText,
    callerFollowUpSent,
    callerFollowUpChannel,
    callerFollowUpText,
    bookedSlot: isLeadCaptured
      ? {
          date: preferredDateOnly || 'Ближайшая дата',
          time: preferredTime || '18:30',
          service: resolvedServiceLabel.slice(0, 60),
          isRealtimeChecked: true,
        }
      : undefined,
    transferDetails: transferTriggered
      ? {
          targetPhone: transferPhone || phone || '',
          reason: transferTriggered.reason || 'human_request',
          summarySentToStaff: true,
        }
      : undefined,
    capturedData: {
      clientName: finalCallerName,
      phone: extractedPhone.replace(' (Тест)', ''),
      service: resolvedServiceLabel.slice(0, 70),
      preferredDate,
      preferredTime,
      cityOrBranch: address || tmpl.address,
      estimatedPriceByn: dealValueByn || undefined,
      urgency: isLeadCaptured ? 'high' : 'normal',
    },
    transcript: messages.map((m) => ({
      speaker: m.speaker === 'user' ? 'caller' : 'assistant',
      text: m.text.replace(/\[(WARM_TRANSFER_TRIGGERED)[^\]]*\]\s*/g, ''),
      time: m.time,
    })),
  };
}

/**
 * Detects a request to transfer the call to a human or a complaint/dispute.
 */
export function detectWarmTransferRequest(
  text: string,
  triggers: ('human_request' | 'conflict' | 'conflict_or_complaint' | 'complex_query')[] = [
    'human_request',
    'conflict',
    'conflict_or_complaint',
    'complex_query',
  ]
): {
  isTransferRequested: boolean;
  reason?: 'human_request' | 'conflict' | 'complex_query';
  triggerPhrase?: string;
} {
  const clean = text.toLowerCase().trim();

  // 1. Human request (requires an explicit transfer/call verb or "живой сотрудник/оператор" so "нужен специалист по имплантации" isn't misclassified)
  if (triggers.includes('human_request')) {
    const humanMatch =
      /(?:позовите|позови|соедините|соедини|переведите|переведи|переключите|переключи|свяжите|свяжи|дайте\s+трубку)\s*(?:меня\s+)?(?:с\s+|на\s+)?(?:(?:живого|живым|дежурного|старшего|главного)\s+)?(?:человек\w*|оператор\w*|менеджер\w*|администратор\w*|директор\w*|руководител\w*|специалист\w*)|(?:поговорить|разговаривать)\s+с\s+(?:(?:живым|старшим|главным)\s+)?(?:человеком|оператором|менеджером|администратором|директором|руководителем)|живо(?:й|го|му|м)\s+(?:оператор\w*|менеджер\w*|человек\w*|специалист\w*|сотрудник\w*|администратор\w*)|хватит\s+робота|не\s+хочу\s+(?:говорить\s+)?с\s+(?:роботом|ботом|автоответчиком)|дай(?:те)?\s+(?:мне\s+)?(?:живого\s+)?(?:человека|оператора|менеджера)|^(?:на\s+|к\s+)?(?:менеджер[ауом]?|оператор[ауом]?|живого\s+менеджера|живого\s+оператора)[.!?\s]*$/i;
    const isLooseHumanReq =
      (clean.includes('оператор') || clean.includes('человек') || clean.includes('менеджер') || clean.includes('администратор')) &&
      (clean.includes('соедини') || clean.includes('позови') || clean.includes('переключи') || clean.includes('переведи') || clean.includes('свяжи') || clean.includes('живой') || clean.includes('живым') || clean.includes('живого'));

    if (humanMatch.test(clean) || isLooseHumanReq) {
      return {
        isTransferRequested: true,
        reason: 'human_request',
        triggerPhrase: 'Запрос живого сотрудника',
      };
    }
  }

  // 2. Conflict or complaint (supports both 'conflict' and 'conflict_or_complaint' from SipSettings)
  if (triggers.includes('conflict') || triggers.includes('conflict_or_complaint')) {
    const conflictMatch =
      /жалоб[ауые]|претензи[яюи]|верните\s+деньги|обман|мошенник|хамств|подам\s+в\s+суд|жалобную\s+книгу|не\s+согласен\s+с\s+ценой|ужасное\s+обслуживание/i;
    if (conflictMatch.test(clean)) {
      return {
        isTransferRequested: true,
        reason: 'conflict',
        triggerPhrase: 'Конфликтная ситуация / Претензия',
      };
    }
  }

  // 3. Complex query outside scope
  if (triggers.includes('complex_query')) {
    const complexMatch =
      /сложный вопрос|нестандартная ситуация|тендер|бухгалтерия|безналичный расчет с юрлицом|оптовые поставки|договор сотрудничества/i;
    if (complexMatch.test(clean)) {
      return {
        isTransferRequested: true,
        reason: 'complex_query',
        triggerPhrase: 'Сложный корпоративный запрос',
      };
    }
  }

  return {
    isTransferRequested: false,
  };
}
