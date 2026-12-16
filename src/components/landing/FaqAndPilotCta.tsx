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

export const OBJECTION_FAQS = [
  {
    q: 'Как подключается существующий номер А1, МТС или Белтелеком и есть ли задержка гудков?',
    a: 'Смена рекламного номера не требуется, приём работает официально в Минске и всех областях РБ (до 10 одновременных звонков). Подключение выполняется исключительно через внутреннюю SIP-линию вашей собственной облачной АТС юрлица или ИП (А1 «Виртуальная АТС», МТС «Облачная АТС», Белтелеком IMS / ВАТС, Unitalk, Битрикс24) без переадресации на сторонние номера: в рабочее время сначала 10–12 секунд могут звонить телефоны сотрудников (либо ответ с 1-го гудка — до 1 сек), а если не ответили, линия занята или наступил вечер — вызов внутри вашей АТС бесплатно (0 BYN за переадресацию) принимает голосовой ИИ-администратор. Если у компании пока обычная SIM без облачной АТС, инженер поможет за 1 день подключить официальную ВАТС у вашего оператора.',
  },
  {
    q: 'Какая реальная задержка ответа в разговоре и не раздражает ли бот клиентов?',
    a: 'В отличие от кнопочных IVR-меню «нажмите 1», ИИ-администратор ведёт живой диалог и позволяет собеседнику перебивать. Реальная пауза между окончанием фразы абонента и началом ответа на телефонной линии составляет около 1 секунды (обычно 0,8–1,3 сек) — как у живого администратора. Если во время звонка нужно проверить расписание в YCLIENTS или Google Календаре, бот сразу произносит короткую фразу («Секунду, проверю свободные окошки…»), чтобы в трубке не висела тишина. По первой просьбе «соедините с менеджером» вызов переводится на сотрудника.',
  },
  {
    q: 'Сколько времени занимает запуск и можно ли отключиться без штрафов?',
    a: 'Инженерная настройка под ваш прайс-лист, расписание и SIP-линию занимает 1–2 рабочих дня с момента заявки и стоит 0 BYN. Ежемесячной абонплаты и обязательного срока договора нет: вы можете в любой день поставить приём звонков на паузу в кабинете руководителя или отключить SIP-маршрут в своей АТС без штрафов и неустоек, оплатив только фактически наговоренные секунды.',
  },
  {
    q: 'Как считаются секунды с 6-й секунды, что происходит на пороге 80 / 100 BYN и какие акты получает бухгалтерия?',
    a: 'Единая ставка постоплаты — 0,65 BYN/мин без НДС (ИП Беляков К. О., УНП 193991846; для плательщиков НДС на ОСН входящий НДС к вычету не выделяется, вся сумма относится на затраты). Гудки до ответа, автоответчики и короткие вызовы до 5 секунд включительно стоят 0 BYN. С 6-й секунды действует честная посекундная тарификация без минимального 15-секундного порога и без округления до минут (лимит одного разговора — до 5 минут с вежливым прощанием). При наборе 80 BYN внутри месяца приходит мягкое SMS со ссылкой оплаты в 1 клик (ЕРИП/карта), при этом бот продолжает работать без остановки; пауза включается только на защитном потолке 100 BYN до оплаты счёта. По итогам месяца доступен счёт на оплату по безналу (р/с), оплата через bePaid/ЕРИП и односторонний акт по постановлению Минфина РБ № 13.',
  },
  {
    q: 'Где хранятся заявки, какие субпроцессоры обрабатывают речь и как учитывается Закон РБ №\u00A099‑З?',
    a: 'База данных личного кабинета, карточки лидов, счета и текстовые сводки размещены на сервере в Республике Беларусь (hoster.by, г. Минск) с изоляцией аккаунтов и автоудалением логов через 90 дней (либо за 24 часа по запросу). Базовый речевой контур работает без серверов США: потоковая SIP-маршрутизация и речевой диалог в реальном времени по TLS 1.3 выполняются исключительно через инфраструктуру в юрисдикциях с надлежащим уровнем защиты ПДн (Приказ НЦЗПД РБ № 14 — ЕАЭС / РФ): ООО «Фастком» (Voximplant.ru — SIP-шлюз без записи аудио) и ООО «Яндекс.Облако» (Yandex AI Studio Realtime API и SpeechKit — без хранения звука и без дообучения моделей). Опциональная синхронизация записи с Google Calendar выполняется только в случае, если сам Заказчик подключил эту интеграцию (по поручению Оператора ПДн, ст. 9 Закона № 99-З). Заказчик выступает Оператором ПДн своих клиентов, ИП Беляков К. О. — уполномоченным лицом (ст. 7 Закона № 99-З); голосовое приветствие информирует абонента о записи и даёт альтернативу связи с живым менеджером.',
  },
  {
    q: 'Как ИИ-администратор работает в клиниках и стоматологиях и что при сбое провайдера?',
    a: 'В сценариях для медцентров и стоматологий жёстко запрещены медицинские рекомендации, постановка диагнозов, подбор препаратов и сбор анамнеза: ассистент консультирует только по прейскуранту в BYN, страховым полисам ДМС и свободным окнам врачей, переводя сложные обращения на регистратуру. Если внешний облачный ИИ-сервис временно недоступен, вызов не тарифицируется у Voxi.by и автоматически остаётся на вашей основной или резервной линии.',
  },
  {
    q: 'Понимает ли бот белорусский язык, живую речь с уличным шумом и местные адреса?',
    a: 'Основной язык ответа и синтеза речи — русский, адаптированный под белорусские названия улиц, населённых пунктов, фамилии и расчёты в BYN. Система шумоподавления устойчива к дорожному и производственному фону, а распознавание понимает базовые фразы на белорусском языке и смешанную речь, вежливо отвечая по-русски.',
  },
];

const SUBPROCESSORS = [
  {
    contour: 'Хранение БД, заявок и счетов',
    provider: 'ООО «Надежные программы» (hoster.by)',
    jurisdiction: 'Республика Беларусь (г. Минск)',
    dataScope: 'Кабинет, карточки лидов, текстовые сводки, счета',
    retention: 'До 90 дней (удаление за 24 ч по запросу)',
  },
  {
    contour: 'Потоковая SIP-маршрутизация вызовов',
    provider: 'ООО «Фастком» (Voximplant.ru)',
    jurisdiction: 'РФ (белый список НЦЗПД РБ, Приказ № 14)',
    dataScope: 'Потоковый SIP-вызов с ВАТС клиента (TLS / SRTP)',
    retention: 'Запись аудио отключена; 0 дней хранения',
  },
  {
    contour: 'Речевой ИИ-диалог (Realtime API + веб-демо)',
    provider: 'ООО «Яндекс.Облако» (Yandex AI Studio, SpeechKit)',
    jurisdiction: 'РФ (белый список НЦЗПД РБ, Приказ № 14)',
    dataScope: 'Потоковое распознавание и синтез речи LiveTTS во время звонка',
    retention: 'Потоковая сессия без сохранения аудио и дообучения',
  },
  {
    contour: 'Эквайринг и ЕРИП',
    provider: 'ООО «ИКомЧардж» (bePaid)',
    jurisdiction: 'Республика Беларусь',
    dataScope: 'Оплата счетов картой или через ЕРИП',
    retention: 'По правилам платёжной системы РБ',
  },
  {
    contour: 'Онлайн-запись в календарь (опционально)',
    provider: 'Google Calendar API (Google LLC)',
    jurisdiction: 'США (только при выборе Заказчиком по ст. 9 Закона № 99-З)',
    dataScope: 'Имя, телефон, услуга и слот времени при бронировании',
    retention: 'В календаре Заказчика',
  },
];

export const FaqAndPilotCta: React.FC<FaqAndPilotCtaProps> = ({ onOpenAuth, onOpenVoiceTest }) => {
  // First FAQ starts open; remaining items use hidden="until-found" so they stay compact visually while remaining 100% present in HTML & searchable via Ctrl+F
  const [openIndices, setOpenIndices] = useState<number[]>(() => [0]);
  const [showDataArchitecture, setShowDataArchitecture] = useState<boolean>(false);
  const accordionRef = useRef<HTMLDivElement>(null);
  const dataArchPanelRef = useRef<HTMLDivElement>(null);

  const allOpen = openIndices.length === OBJECTION_FAQS.length;

  const toggleIndex = (idx: number) => {
    setOpenIndices((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  const toggleAll = () => {
    if (allOpen) {
      setOpenIndices([]);
    } else {
      setOpenIndices(OBJECTION_FAQS.map((_, idx) => idx));
    }
  };

  // Sync hidden="until-found" attribute when user collapses items and keep Find-in-page `beforematch` working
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
    const panel = dataArchPanelRef.current;
    if (!panel) return;
    if (showDataArchitecture) {
      panel.removeAttribute('hidden');
    } else {
      panel.setAttribute('hidden', 'until-found');
    }
  }, [showDataArchitecture]);

  useEffect(() => {
    const root = accordionRef.current;
    if (!root) return;

    if (!('onbeforematch' in HTMLElement.prototype)) {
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
      <div className="w-full max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 space-y-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
          {/* Left Sticky Column */}
          <div className="lg:col-span-4 lg:sticky lg:top-28 space-y-6">
            <h2 id="faq-heading" className="font-display font-bold text-black text-[38px] sm:text-[50px] lg:text-[58px] leading-[0.96] tracking-[-0.045em]">
              Частые
              <br />
              вопросы
            </h2>

            <p className="text-[15px] leading-relaxed text-[#525252]">
              Подробности о подключении номеров, задержке ответа, тарификации с 6-й секунды, пороге 80/100 BYN и Законе РБ № 99‑З.
            </p>

            <button
              type="button"
              aria-expanded={allOpen}
              onClick={toggleAll}
              className="inline-flex items-center px-4 py-2 rounded-full border border-black/[0.14] hover:border-black bg-white text-[12px] font-mono font-semibold text-black transition-colors cursor-pointer"
            >
              {allOpen ? 'Свернуть все ответы' : 'Развернуть все ответы'}
            </button>

            <div className="pt-4 border-t border-black/[0.08] space-y-2.5 text-[13px]">
              <div className="text-[12.5px] font-medium text-[#6e6e73]">Нужна консультация инженера?</div>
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

          {/* Right 8 Cols: Accessible DOM-Rendered Accordion */}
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
                        className="w-full py-5 sm:py-6 flex items-center justify-between gap-4 text-left font-display text-[17px] sm:text-[20px] font-semibold tracking-[-0.02em] text-black hover:text-[#FE432A] transition-colors cursor-pointer"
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

        {/* Collapsible Data Architecture & Subprocessors Card (Law 99-Z) */}
        <div className="rounded-[24px] bg-[#F5F5F5] border border-black/[0.08] overflow-hidden">
          <button
            type="button"
            aria-expanded={showDataArchitecture}
            aria-controls="voxi-data-architecture-panel"
            onClick={() => setShowDataArchitecture((prev) => !prev)}
            className="w-full px-6 py-5 sm:px-8 sm:py-6 flex flex-wrap items-center justify-between gap-3 text-left hover:bg-black/[0.02] transition-colors cursor-pointer"
          >
            <div className="flex flex-wrap items-center gap-2.5">
              <ShieldCheckIcon size={18} className="text-[#1C3B36] shrink-0" />
              <span className="font-display text-[15px] sm:text-[16px] font-bold text-black">
                Архитектура безопасности и реестр субпроцессоров (Закон РБ №{'\u00A0'}99‑З)
              </span>
              <span className="font-mono text-[10.5px] px-2.5 py-0.5 rounded-full bg-white border border-black/[0.08] text-[#525252]">
                БД в РБ · только белый список НЦЗПД
              </span>
            </div>
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-black shrink-0">
              <span>{showDataArchitecture ? 'Свернуть' : 'Показать'}</span>
              <ChevronDown
                className={`h-4 w-4 text-[#525252] transition-transform duration-200 ${
                  showDataArchitecture ? 'rotate-180 text-black' : ''
                }`}
                aria-hidden="true"
              />
            </span>
          </button>

          {showDataArchitecture && (
          <div
            id="voxi-data-architecture-panel"
            ref={dataArchPanelRef}
          >
            <div className="px-6 pb-7 sm:px-8 sm:pb-8 pt-1 space-y-6 border-t border-black/[0.06]">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 pt-5 text-[13.5px] leading-relaxed text-[#404040]">
                <div className="rounded-[20px] bg-white border border-black/[0.06] p-5 space-y-2">
                  <h3 className="font-display text-[16px] font-bold text-black">
                    1. Роли Оператора и уполномоченного лица
                  </h3>
                  <p>
                    Ваша компания выступает <strong>Оператором ПДн</strong> звонящих клиентов, а ИП Беляков К. О. — <strong>уполномоченным лицом</strong> по договору поручения (ст. 7 Закона № 99‑З). Голосовая фраза «разговор записывается» информирует абонента и сразу предлагает живую альтернативу («соедините с менеджером»); правовое основание обработки и трансграничной передачи Оператор определяет в своей Политике ПДн.
                  </p>
                </div>

                <div className="rounded-[20px] bg-white border border-black/[0.06] p-5 space-y-2">
                  <h3 className="font-display text-[16px] font-bold text-black">
                    2. Локализация в РБ и отключение облачной аудиозаписи
                  </h3>
                  <p>
                    Учётные записи, карточки лидов, счета и текстовые расшифровки хранятся на сервере в <strong>Республике Беларусь (hoster.by)</strong> и автоматически очищаются через <strong>90 дней</strong> (или за 24 часа по запросу). Потоковый голосовой шлюз работает строго в контуре государств с надлежащим уровнем защиты ПДн (Приказ НЦЗПД № 14) с отключённой записью аудиофайлов.
                  </p>
                </div>

                <div className="rounded-[20px] bg-white border border-black/[0.06] p-5 space-y-2">
                  <h3 className="font-display text-[16px] font-bold text-black">
                    3. Коммерческие API без дообучения моделей
                  </h3>
                  <p>
                    Потоковое распознавание и синтез речи идут по TLS 1.3 через платные коммерческие API-аккаунты провайдеров, чьи стандартные условия (Commercial API Data Usage Terms) запрещают дообучение публичных моделей на клиентском трафике. Для медцентров сбор диагнозов и анамнеза отключён.
                  </p>
                </div>
              </div>

              {/* Accessible Responsive Subprocessors Table */}
              <div className="rounded-[20px] bg-white border border-black/[0.06] p-5 space-y-3">
                <div className="font-mono text-[10.5px] uppercase tracking-[0.09em] text-[#525252] font-semibold">
                  ОТКРЫТЫЙ РЕЕСТР СУБПРОЦЕССОРОВ И ИНФРАСТРУКТУРЫ
                </div>
                <div
                  tabIndex={0}
                  role="region"
                  aria-labelledby="subprocessors-table-caption"
                  className="voxi-table-region"
                >
                  <table className="voxi-responsive-table text-left text-[12.5px]">
                    <caption id="subprocessors-table-caption" className="sr-only">
                      Список инфраструктуры и субпроцессоров обработки данных Voxi.by с указанием юрисдикции и сроков хранения
                    </caption>
                    <thead>
                      <tr className="border-b border-black/[0.1] font-mono text-[10px] uppercase tracking-[0.09em] text-[#737373]">
                        <th scope="col" className="py-2.5 pr-4 font-semibold">Контур</th>
                        <th scope="col" className="py-2.5 px-4 font-semibold">Провайдер</th>
                        <th scope="col" className="py-2.5 px-4 font-semibold">Юрисдикция</th>
                        <th scope="col" className="py-2.5 px-4 font-semibold">Состав данных</th>
                        <th scope="col" className="py-2.5 pl-4 font-semibold">Хранение</th>
                      </tr>
                    </thead>
                    <tbody>
                      {SUBPROCESSORS.map((row) => (
                        <tr
                          key={row.contour}
                          className="border-b border-black/[0.06] last:border-b-0 text-[#404040]"
                        >
                          <th scope="row" className="py-3 pr-4 font-semibold text-black">
                            {row.contour}
                          </th>
                          <td data-label="Провайдер" className="py-3 px-4">
                            {row.provider}
                          </td>
                          <td data-label="Юрисдикция" className="py-3 px-4 font-mono text-[11.5px] text-black">
                            {row.jurisdiction}
                          </td>
                          <td data-label="Состав данных" className="py-3 px-4">
                            {row.dataScope}
                          </td>
                          <td data-label="Хранение" className="py-3 pl-4">
                            {row.retention}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
          )}
        </div>

        {/* Final Conversion CTA Banner */}
        <div className="mt-16 lg:mt-20 rounded-[28px] bg-[#141416] p-8 sm:p-10 lg:p-12 text-white flex flex-col lg:flex-row lg:items-center justify-between gap-8">
          <div className="space-y-3 max-w-2xl">
            <h2 className="font-display text-[30px] sm:text-[40px] lg:text-[46px] font-bold leading-[1.04] tracking-[-0.038em] text-white">
              Запустите голосового администратора на вашем номере
            </h2>
            <p className="text-[14.5px] sm:text-[15.5px] text-white/70 leading-relaxed">
              Оставьте короткую заявку или проверьте диалог в браузере — инженер Voxi.by настроит сценарий под ваш прайс и облачную АТС за 1–2 рабочих дня без абонплаты и обязательств по сроку.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {onOpenAuth && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="min-h-[48px] px-6 rounded-full bg-white hover:bg-[#F5F5F7] text-[#1d1d1f] text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <span>Оставить заявку</span>
                <ArrowRightUpIcon size={16} />
              </button>
            )}
            {onOpenVoiceTest && (
              <button
                type="button"
                onClick={onOpenVoiceTest}
                className="min-h-[48px] px-6 rounded-full bg-white/12 hover:bg-white/20 text-white text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <PhoneCallingRoundedIcon size={17} />
                <span>Послушать демо</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
