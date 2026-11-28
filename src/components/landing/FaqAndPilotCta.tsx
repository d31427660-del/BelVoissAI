import React, { useState, useEffect, useRef } from 'react';
import {
  PhoneCallingRoundedIcon,
  ArrowRightUpIcon,
  ShieldCheckIcon,
} from '@solar-icons/react/bold-duotone';
import { ChevronDown } from 'lucide-react';
import { VOXI_CONTACTS, TelegramIcon } from '../../lib/contacts';

interface FaqAndPilotCtaProps {
  onOpenAuth?: () => void;
  onOpenVoiceTest?: () => void;
}

const OBJECTION_FAQS = [
  {
    q: 'Понимает ли бот белорусский язык, живую речь с шумом и местные адреса?',
    a: 'Основной язык диалога и синтеза речи — русский (адаптированный под белорусские названия улиц, населённых пунктов, фамилии и расчёты в BYN). ИИ-ассистент устойчив к дорожному шуму и понимает базовые фразы на белорусском языке и смешанную русско-белорусскую речь («трасянку»), вежливо отвечая по-русски. Полноценный голосовой ответ на литературном белорусском языке в текущих нейросетевых голосах (ElevenLabs Flash v2.5 / Cartesia) пока не поддерживается.',
  },
  {
    q: 'Не раздражает ли бот клиентов и что именно означает показатель «~0.5 сек»?',
    a: 'В отличие от кнопочных меню «нажмите 1», Voxi.by ведёт обычный голосовой диалог и позволяет собеседнику перебивать. Трубку на входящем вызове система снимает с первого гудка (менее 1 секунды), а показатель ~0.5 сек (450–650 мс) — это пауза между окончанием фразы клиента и началом ответа ИИ-ассистента. В начале разговора бот честно представляется голосовым ИИ-ассистентом и предупреждает о записи.',
  },
  {
    q: 'Как быстро запускается ИИ-перехватчик под ключ под нашу сферу?',
    a: 'Вам не нужно самим разбираться в промптах или телефонии: вы оставляете короткую заявку из 4 полей на сайте, а инженеры Voxi.by бесплатно (0 BYN) собирают сценарий под ваш прайс в BYN, подключают номер А1, МТС или Белтелеком и настраивают интеграцию с YCLIENTS, Google Календарём или Telegram. Вы сразу получаете готовый кабинет руководителя с записями звонков.',
  },
  {
    q: 'Как бот ведёт себя в медицинских центрах и при сложных или конфликтных вопросах?',
    a: 'Ассистент опирается только на утверждённый вами прайс и базу знаний. В сценариях для клиник и стоматологий жёстко запрещены медицинские советы, постановка диагнозов и подбор препаратов: бот информирует только по стоимости услуг, полисам ДМС и свободным окнам врачей. При острой симптоматике, нестандартном вопросе или первой просьбе клиента звонок мгновенно переводится на живого администратора.',
  },
  {
    q: 'Как подключить существующий номер А1, МТС или Белтелеком в Минске и регионах?',
    a: 'Приём вызовов работает для мобильных и городских номеров всех областей Беларуси (до 10 одновременных звонков на линию в базовом тарифе; больше — по запросу). Наши инженеры бесплатно подключают вашу корпоративную АТС (А1 «Виртуальная АТС», МТС «Облачная АТС», Unitalk, IMS «Белтелеком») по прямому SIP-каналу либо настраивают условную переадресацию пропущенных и ночных вызовов с обычной SIM-карты без смены вашего рекламного номера (0 BYN/мес).',
  },
  {
    q: 'Как работает постоплата 0.65 BYN/мин, защитный порог 100 BYN и какие акты получает бухгалтерия?',
    a: 'Настройка под ключ и абонентская плата — 0 BYN/мес. Действует единый тариф постоплаты по факту: 0.65 BYN/мин без НДС (ИП Беляков К. О., УНП 193991846). Гудки до ответа, короткие сбросы до 5 секунд и автоответчики стоят 0 BYN; состоявшиеся разговоры считаются посекундно (минимальный порог — 15 секунд, потолок — 3,5 минуты). Для защиты вашего бюджета также встроены антиспам (до 3 вызовов в час с одного номера) и порог постоплаты 100 BYN: если за месяц сумма меньше 100 BYN — вы спокойно оплачиваете счёт 1-го числа; если при шквале звонков порог 100 BYN достигнут раньше — руководителю приходит SMS со ссылкой на оплату в 1 клик через bePaid/ЕРИП. Закрывающие документы — односторонние акты оказанных услуг по постановлению Минфина РБ от 12.02.2018 № 13.',
  },
  {
    q: 'Где хранятся заявки и как соблюдается Закон РБ №\u00A099‑З при облачной обработке речи?',
    a: 'Учётные записи, карточки заявок, счета и текстовые расшифровки хранятся на сервере в Республике Беларусь с изоляцией аккаунтов и автоматически удаляются через 90 дней (либо в течение 24 часов по вашему запросу). Потоковое распознавание, диалог и синтез речи в телефонной линии выполняются по шифрованному каналу TLS 1.3 через облачный контур Vapi.ai (Deepgram Nova‑2 RU, GPT‑4o‑mini и голоса ElevenLabs Flash v2.5 / Cartesia; веб-демо в браузере — Yandex SpeechKit) без использования записей для дообучения моделей, в соответствии со ст. 9 Закона РБ № 99‑З и принципом минимизации ПДн. Клиникам рекомендуем не запрашивать по телефону диагнозы и согласовать формулировку локального уведомления с профильным юристом в РБ.',
  },
];

export const FaqAndPilotCta: React.FC<FaqAndPilotCtaProps> = ({ onOpenAuth, onOpenVoiceTest }) => {
  // Open #1 and #7 (99-Z & SpeechKit) by default so FAQ #7 is immediately visible AND keep all closed answers mounted in DOM with hidden="until-found"
  const [openIndices, setOpenIndices] = useState<number[]>([0, 6]);
  const accordionRef = useRef<HTMLDivElement>(null);

  const toggleIndex = (idx: number) => {
    setOpenIndices((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  // Sync hidden="until-found" attribute imperatively and handle native Find-in-page `beforematch`
  useEffect(() => {
    const root = accordionRef.current;
    if (!root) return;

    const panels = root.querySelectorAll<HTMLElement>('[data-faq-panel]');
    panels.forEach((panel) => {
      const idx = Number(panel.getAttribute('data-faq-panel'));
      if (openIndices.includes(idx)) {
        panel.removeAttribute('hidden');
      } else {
        panel.setAttribute('hidden', 'until-found');
      }
    });
  }, [openIndices]);

  useEffect(() => {
    const root = accordionRef.current;
    if (!root) return;

    if (!('onbeforematch' in HTMLElement.prototype)) {
      // Fallback for browsers without hidden="until-found" support (e.g. Safari): expand all & sync aria-expanded
      setOpenIndices(OBJECTION_FAQS.map((_, i) => i));
      return;
    }

    const onBeforeMatch = (event: Event) => {
      const target = (event.target as HTMLElement | null)?.closest('[data-faq-panel]');
      if (!target) return;
      const idx = Number(target.getAttribute('data-faq-panel'));
      if (!Number.isNaN(idx)) {
        setOpenIndices((prev) => (prev.includes(idx) ? prev : [...prev, idx]));
      }
    };

    root.addEventListener('beforematch', onBeforeMatch);
    return () => root.removeEventListener('beforematch', onBeforeMatch);
  }, []);

  return (
    <section
      id="faq"
      className="bg-white py-20 lg:py-28 scroll-mt-24"
    >
      <div className="w-full max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 space-y-14">
        {/* Explicit Data Processing, Voice AI Stack & Law 99-Z Architecture Block */}
        <div className="rounded-[28px] bg-[#F5F5F5] border border-black/[0.08] p-7 sm:p-9 lg:p-10 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.1em] text-black font-semibold">
              <ShieldCheckIcon size={17} className="text-[#1C3B36]" />
              <span>ОБРАБОТКА ДАННЫХ · ГОЛОСОВОЙ СТЕК ИИ · ЗАКОН РБ № 99‑З</span>
            </div>
            <span className="font-mono text-[10.5px] px-3 py-1 rounded-full bg-white border border-black/[0.08] text-[#404040]">
              Хранение заявок и расшифровок в РБ · автоудаление через 90 дней
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 text-[13.5px] leading-relaxed text-[#404040]">
            <div className="rounded-[20px] bg-white border border-black/[0.06] p-5 space-y-2">
              <h3 className="font-display text-[16px] font-bold text-black">
                1. Промышленный голосовой стек (~0.5 сек)
              </h3>
              <p>
                Входящие звонки обрабатываются по шифрованному протоколу TLS 1.3 через облачный голосовой контур <strong>Vapi.ai</strong>: распознавание речи <strong>Deepgram Nova‑2 (RU)</strong>, логика диалога <strong>GPT‑4o‑mini</strong> и живой синтез речи <strong>ElevenLabs Flash v2.5 / Cartesia</strong> (веб-демо на сайте — Yandex SpeechKit). Данные не используются для дообучения моделей.
              </p>
            </div>

            <div className="rounded-[20px] bg-white border border-black/[0.06] p-5 space-y-2">
              <h3 className="font-display text-[16px] font-bold text-black">
                2. Где и сколько хранятся записи
              </h3>
              <p>
                База данных кабинета руководителя, карточки лидов, счета и текстовые расшифровки размещены на сервере в <strong>Республике Беларусь</strong> с логической изоляцией каждого заказчика. Стандартный срок хранения журналов звонков — <strong>90 календарных дней</strong> (с автоматической очисткой или удалением за 24 часа по запросу).
              </p>
            </div>

            <div className="rounded-[20px] bg-white border border-black/[0.06] p-5 space-y-2">
              <h3 className="font-display text-[16px] font-bold text-black">
                3. Режим для клиник и ст. 9 Закона № 99‑З
              </h3>
              <p>
                В начале разговора бот предупреждает, что звонок принимает ИИ-ассистент и ведётся запись. Трансграничная потоковая передача аудио в облачный шлюз осуществляется с соблюдением <strong>ст. 9 Закона РБ № 99‑З</strong> и минимизацией ПДн; для медцентров бот запрашивает только имя, телефон и время визита без сбора диагнозов.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-4">
          <span className="font-mono text-[11px] tracking-[0.11em] uppercase text-black shrink-0">
            ВОПРОСЫ И ВОЗРАЖЕНИЯ
          </span>
          <div className="hidden sm:block h-px flex-1 bg-black/[0.08]" aria-hidden="true" />
          <span className="font-mono text-[11px] tracking-[0.11em] uppercase text-[#737373] shrink-0">
            ЧЕСТНЫЕ ОТВЕТЫ БЕЗ МЕЛКОГО ШРИФТА
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
          {/* Left Sticky Column */}
          <div className="lg:col-span-4 lg:sticky lg:top-28 space-y-6">
            <h2 id="faq-heading" className="font-display font-bold text-black text-[38px] sm:text-[50px] lg:text-[58px] leading-[0.96] tracking-[-0.045em]">
              Частые
              <br />
              вопросы
            </h2>

            <p className="text-[15px] leading-relaxed text-[#525252]">
              Коротко и открыто отвечаем на вопросы владельцев, бухгалтеров и юристов перед запуском ИИ-администратора.
            </p>

            <div className="pt-4 border-t border-black/[0.08] space-y-2.5 text-[13px]">
              <div className="editorial-mono text-[#737373]">НУЖНА КОНСУЛЬТАЦИЯ ПО ВАШЕМУ КЕЙСУ?</div>
              <div className="flex flex-wrap items-center gap-2.5">
                <a
                  href={VOXI_CONTACTS.telegramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-full bg-[#F5F5F5] hover:bg-black hover:text-white text-black font-medium transition-colors"
                >
                  <TelegramIcon size={13} />
                  <span>{VOXI_CONTACTS.telegramHandle}</span>
                </a>
                <a
                  href={VOXI_CONTACTS.phoneTel}
                  className="inline-flex items-center min-h-[44px] px-4 py-2 rounded-full border border-black/[0.12] hover:border-black text-black font-mono text-[12px] transition-colors"
                >
                  {VOXI_CONTACTS.phoneDisplay}
                </a>
              </div>
            </div>
          </div>

          {/* Right 8 Cols: Accessible DOM-Rendered Accordion (all answers stay in HTML & Find-in-Page) */}
          <div className="lg:col-span-8" ref={accordionRef}>
            <div className="border-t border-black/[0.12]">
              {OBJECTION_FAQS.map((faq, idx) => {
                const isOpen = openIndices.includes(idx);
                const panelId = `faq-answer-${idx + 1}`;
                return (
                  <div key={idx} className="border-b border-black/[0.1]">
                    <h3 className="m-0">
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        aria-controls={panelId}
                        onClick={() => toggleIndex(idx)}
                        className="w-full py-6 flex items-center justify-between gap-4 text-left font-display text-[17px] sm:text-[20px] font-semibold tracking-[-0.02em] text-black hover:text-[#FE432A] transition-colors cursor-pointer"
                      >
                        <span className="flex items-baseline gap-4">
                          <span className="font-mono text-[11px] font-medium text-[#737373] shrink-0">
                            {String(idx + 1).padStart(2, '0')}
                          </span>{' '}
                          <span>{faq.q}</span>
                        </span>
                        <ChevronDown
                          className={`h-4 w-4 shrink-0 text-[#737373] transition-transform duration-200 ${
                            isOpen ? 'rotate-180 text-black' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                    </h3>
                    <div
                      id={panelId}
                      data-faq-panel={idx}
                      hidden={isOpen ? undefined : ('until-found' as unknown as boolean)}
                    >
                      <div className="pb-6 pl-0 sm:pl-9 text-[14.5px] sm:text-[15.5px] leading-[1.65] text-[#404040]">
                        {faq.a}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Final Conversion Pilot CTA Banner */}
        <div className="mt-16 lg:mt-20 voxi-dot-surface rounded-[28px] p-8 sm:p-10 lg:p-12 text-white border border-black flex flex-col lg:flex-row lg:items-center justify-between gap-8">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 font-mono text-[10.5px] uppercase tracking-[0.1em] text-[#6BFF91]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#6BFF91]" />
              <span>НАСТРОЙКА ПОД КЛЮЧ — 0 BYN · АБОНПЛАТА — 0 BYN/МЕС</span>
            </div>
            <h2 className="font-display text-[30px] sm:text-[42px] lg:text-[48px] font-bold leading-[1.02] tracking-[-0.04em] text-white">
              Запустите ИИ-перехватчик под ключ с оплатой по факту
            </h2>
            <p className="text-[14.5px] sm:text-[15.5px] text-white/75 leading-relaxed">
              Послушайте тестовый диалог прямо в браузере или оставьте короткую заявку — наши инженеры бесплатно настроят бота под ваш прайс и номер РБ.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {onOpenVoiceTest && (
              <button
                type="button"
                onClick={onOpenVoiceTest}
                className="min-h-[48px] px-6 rounded-full bg-[#6BFF91] hover:bg-[#52F07A] text-black text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <PhoneCallingRoundedIcon size={17} />
                <span>Демо-звонок</span>
              </button>
            )}
            {onOpenAuth && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="min-h-[48px] px-6 rounded-full bg-white hover:bg-[#D8E738] text-black text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <span>Подключить под ключ</span>
                <ArrowRightUpIcon size={16} />
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
