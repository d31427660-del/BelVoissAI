import React, { useState, useLayoutEffect, useRef } from 'react';
import { CloseCircleIcon, ShieldCheckIcon } from '@solar-icons/react/bold-duotone';
import { VOXI_CONTACTS, TelegramIcon, WhatsAppIcon, InstagramIcon } from '../lib/contacts';

export type LegalDocType = 'privacy' | 'offer' | 'sla';

export const FOOTER_NICHE_LINKS: Array<{ slug: string; label: string }> = [
  { slug: '/sto', label: 'СТО и автосервис' },
  { slug: '/shinomontazh', label: 'Шиномонтаж и детейлинг' },
  { slug: '/stomatologiya', label: 'Стоматология' },
  { slug: '/klinika', label: 'Медцентры и клиники' },
  { slug: '/avtoshkola', label: 'Автошколы' },
  { slug: '/salon-krasoty', label: 'Салоны и барбершопы' },
  { slug: '/remont-okon-dverey', label: 'Ремонт, окна и мебель' },
  { slug: '/klining-uslugi', label: 'Клининг и бытовые услуги' },
  { slug: '/nedvizhimost-otdyh', label: 'Недвижимость и агроусадьбы' },
  { slug: '/dostavka-torgovlya', label: 'Доставка и магазины' },
];

interface FooterProps {
  onNavigateSection?: (sectionId: string) => void;
  onNavigateRoute?: (path: string) => void;
  externalDocModal?: LegalDocType | null;
  onCloseExternalDocModal?: () => void;
  onOpenCookieSettings?: () => void;
  onOpenAuth?: () => void;
}

export const LEGAL_DOCS: Record<LegalDocType, { title: string; content: string[] }> = {
  privacy: {
    title: 'Политика обработки персональных данных, субпроцессоры и cookie (Закон РБ № 99-З)',
    content: [
      '1. Разграничение ролей оператора и уполномоченного лица: в отношении учётных данных пользователей сайта и личного кабинета оператором выступает Индивидуальный предприниматель Беляков Кирилл Олегович (УНП 193991846, Республика Беларусь, 220045, г. Минск, ул. Наполеона Орды, д. 11, кв. 58, e-mail: info@voxi.by). В отношении персональных данных абонентов, звонящих на телефонные номера Заказчика (клиники, автошколы, СТО, салона и др.), самостоятельным Оператором выступает Заказчик, а ИП Беляков К. О. действует в качестве уполномоченного лица по поручению Оператора (ст. 7 Закона Республики Беларусь от 07.05.2021 № 99-З «О защите персональных данных»).',
      '2. Правовые основания, уведомление о записи и альтернативный канал связи: голосовое сообщение в начале вызова («вам отвечает голосовой ассистент, разговор записывается, для связи с сотрудником скажите „соедините с менеджером“») обеспечивает прозрачное информирование абонента и возможность немедленного переключения на живого сотрудника без взаимодействия с ИИ. Весь базовый контур хранения БД и потоковой речевой обработки размещён исключительно на территории Республики Беларусь и государств — членов ЕАЭС (Российская Федерация), входящих в официальный перечень государств с надлежащим уровнем защиты прав субъектов персональных данных (Приказ директора НЦЗПД РБ от 15.11.2021 № 14, ст. 9 Закона № 99-З), без использования серверов США. Медицинским организациям запрещается настраивать сбор диагнозов, анамнеза и иных специальных ПДн о состоянии здоровья по телефону.',
      '3. Локализация журнала заявок в РБ и перечень базовых субпроцессоров: база данных личного кабинета, карточки лидов, текстовые сводки и счета размещаются на сервере в Республике Беларусь (ООО «Надежные программы» / hoster.by, г. Минск) с логической изоляцией аккаунтов и автоматическим удалением журналов вызовов через 90 календарных дней (либо в течение 24 часов по запросу). Постоянная запись и хранение аудиофайлов звонков на стороне голосового шлюза отключены. Для потоковой обработки речи в реальном времени по шифрованному протоколу TLS 1.3 привлекаются субпроцессоры из «белого списка» НЦЗПД РБ: ООО «Фастком» / Voximplant.ru (РФ — потоковая SIP-маршрутизация внутренней линии ВАТС Заказчика без хранения аудио), ООО «Яндекс.Облако» / Yandex AI Studio Realtime API, SpeechKit и YandexGPT API (РФ — потоковое распознавание, диалог и синтез речи LiveTTS без сохранения звука); приём платежей осуществляет ООО «ИКомЧардж» / bePaid (Республика Беларусь). Условия коммерческих тарифов Yandex Cloud исключают использование передаваемых по API данных для дообучения публичных моделей.',
      '4. Опциональные внешние интеграции по поручению Заказчика (ст. 7 и ст. 9 Закона № 99-З): передача данных записи (имя, номер телефона абонента, услуга и выбранное время) во внешние CRM или календари осуществляется только при явном выборе и подключении соответствующей интеграции Заказчиком. При подключении Заказчиком сервиса Google Calendar (Google LLC, США — юрисдикция вне перечня Приказа НЦЗПД № 14) трансграничная передача минимального набора данных бронирования выполняется исключительно по поручению Заказчика (самостоятельного Оператора ПДн) для исполнения запроса абонента на запись (ст. 9 Закона № 99-З). Заказчик самостоятельно отражает использование Google Calendar в своей политике обработки ПДн для абонентов.',
      '5. Права субъектов персональных данных: субъект ПДн вправе запросить информацию об обработке своих данных, потребовать их изменения, блокирования или досрочного удаления, направив обращение Оператору либо на info@voxi.by (удаление записей из кабинета в РБ выполняется в течение 24 часов, ответ на обращение — в срок до 15 календарных дней).',
      '6. Обработка файлов cookie и аналитика: сайт использует технические (обязательные) файлы cookie для авторизации, защиты от CSRF и сохранения пользовательского выбора (до 12 месяцев). Аналитические cookie (Яндекс.Метрика, ООО «Яндекс», РФ — перечень Приказа НЦЗПД № 14, без записи ввода в поля форм) и функциональные cookie подключаются исключительно после явного согласия посетителя и управляются через кнопку «Настройки файлов cookie» в футере.',
    ],
  },
  offer: {
    title: 'Публичный договор (оферта) возмездного оказания услуг',
    content: [
      '1. Исполнитель — Индивидуальный предприниматель Беляков Кирилл Олегович, зарегистрированный Минским горисполкомом в ЕГР за № 193991846 (Республика Беларусь, 220045, г. Минск, ул. Наполеона Орды, д. 11, кв. 58), публикует настоящий Публичный договор (ст. 396, 405 ГК РБ) об оказании услуг доступа к программной платформе голосовых ИИ-администраторов Voxi.by (ОКЭД 62010).',
      '2. Порядок подключения и свободный отказ от услуг: акцепт оферты осуществляется путём подачи заявки на сайте voxi.by и/или начала использования личного кабинета с фиксацией УНП Заказчика. Подключение выполняется через собственную виртуальную/облачную АТС (SIP-линию) Заказчика без переадресации вызовов на абонентские номера третьих лиц. Первичная инженерная настройка сценария за 1–2 рабочих дня и ежемесячная абонентская плата составляют 0,00 BYN. Обязательный минимальный срок использования отсутствует: Заказчик вправе в любой день приостановить или прекратить приём звонков без штрафов и неустоек (переключателем паузы в кабинете либо отключением SIP-маршрута в своей АТС), оплатив только фактически потреблённые секунды.',
      '3. Тарификация и пороги 80 / 100 BYN: расчёты производятся в белорусских рублях (BYN) без НДС (Исполнитель применяет режим налогообложения без уплаты НДС согласно НК РБ; входящий НДС для плательщиков НДС не выделяется). Единая ставка постоплаты составляет 0,65 BYN за минуту. Гудки до ответа, автоответчики и короткие вызовы длительностью до 5 секунд включительно не тарифицируются (0,00 BYN). Начиная с 6-й секунды действует посекундная тарификация (длительность в секундах / 60 × 0,65 BYN, без минимального 15-секундного интервала). Максимальная длительность одного автоматического диалога ограничена 5 минутами с предварительной голосовой фразой завершения. При прямом внутреннем SIP-подключении облачной АТС Заказчика плата за переадресацию отсутствует. На отметке 80,00 BYN текущего счёта руководителю направляется предупреждающее SMS со ссылкой оплаты в 1 клик без остановки линии; при достижении защитного порога 100,00 BYN без оплаты приём вызовов временно ставится на паузу до погашения счёта. По итогам месяца счёт выставляется 1-го числа со сроком оплаты 7 календарных дней по безналичному расчёту (р/с) либо через bePaid (ЕРИП, БЕЛКАРТ, Visa, Mastercard).',
      '4. Закрывающие документы: по итогам отчётного месяца оформляется первичный учётный документ — односторонний акт оказанных услуг, составляемый единолично в соответствии с постановлением Министерства финансов Республики Беларусь от 12.02.2018 № 13.',
    ],
  },
  sla: {
    title: 'Регламент доступности и отказоустойчивости (SLA)',
    content: [
      '1. Целевой ориентир доступности и отсутствие платы за простой: целевой эксплуатационный ориентир доступности облачной инфраструктуры маршрутизации составляет 99,5%–99,9% времени в расчётном месяце (за исключением плановых ночных работ 03:00–05:00 по минскому времени и регламентных работ внешних провайдеров связи/ИИ). Поскольку ежемесячная абонентская плата составляет 0,00 BYN/мес, а тарификация ведётся исключительно по факту состоявшихся диалогов, в случае временной недоступности внешних облачных сервисов плата с Заказчика не взимается.',
      '2. Скорость ответа и пропускная способность: при внутреннем SIP-подключении облачной АТС Заказчика снятие трубки выполняется с первого гудка (до 1 сек) либо после заданного интервала неответа сотрудников в правилах маршрутизации АТС Заказчика (например, 10–12 секунд). Типичная задержка ответа на реплику абонента в телефонной линии составляет около 1 секунды (0,8–1,3 сек). Базовая линия поддерживает до 10 одновременных вызовов.',
      '3. Сценарий работы при сбое внешнего провайдера (Failover): платформа интегрирует облачный SIP-шлюз Voximplant.ru и речевой контур Yandex AI Studio Realtime API. Если внешний ИИ-узел не отвечает в течение таймаута соединения до снятия трубки или все параллельные каналы заняты, входящий SIP-вызов отклоняется без снятия трубки, не тарифицируется у Voxi.by и автоматически продолжает звонить на основной телефонной линии Заказчика либо переводится на резервный номер сотрудника.',
      '4. Инженерная поддержка: сопровождение клиентов, корректировка прайс-листа и сценариев осуществляются по e-mail info@voxi.by, телефону +375 (29) 138-71-50 и в Telegram (@voxi_manager) ежедневно с 09:00 до 21:00.',
    ],
  },
};

export const Footer: React.FC<FooterProps> = ({
  onNavigateRoute,
  externalDocModal,
  onCloseExternalDocModal,
  onOpenCookieSettings,
  onOpenAuth,
}) => {
  const [internalDocModal, setInternalDocModal] = useState<LegalDocType | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pressedOutsideRef = useRef(false);

  const activeDocModal = externalDocModal ?? internalDocModal;

  const openInternalDoc = (doc: LegalDocType) => {
    setInternalDocModal(doc);
    if (typeof window !== 'undefined') {
      const pathMap: Record<LegalDocType, string> = {
        privacy: '/privacy',
        offer: '/offer',
        sla: '/sla',
      };
      const titleMap: Record<LegalDocType, string> = {
        privacy: 'Политика конфиденциальности (Закон РБ № 99-З) — Voxi.by',
        offer: 'Публичный договор (оферта) — Voxi.by',
        sla: 'Регламент доступности и отказоустойчивости (SLA) — Voxi.by',
      };
      window.history.pushState({ legalDoc: doc }, '', pathMap[doc]);
      document.title = titleMap[doc];
    }
  };

  const closeDocModal = () => {
    setInternalDocModal(null);
    if (
      typeof window !== 'undefined' &&
      ['/privacy', '/offer', '/sla'].includes(window.location.pathname.toLowerCase())
    ) {
      window.history.pushState({ view: 'landing' }, '', '/');
      document.title = 'Voxi.by — Голосовой ИИ-администратор для бизнеса в Беларуси';
    }
    onCloseExternalDocModal?.();
  };

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (activeDocModal) {
      if (!dialog.open) {
        dialog.showModal();
      } else if (!dialog.matches(':modal')) {
        dialog.close();
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [activeDocModal]);

  const isPointerOutside = (e: React.PointerEvent<HTMLDialogElement>, dialog: HTMLDialogElement) => {
    const rect = dialog.getBoundingClientRect();
    return (
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom
    );
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDialogElement>) => {
    if ('closedBy' in HTMLDialogElement.prototype) return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    pressedOutsideRef.current = isPointerOutside(e, dialog);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDialogElement>) => {
    if ('closedBy' in HTMLDialogElement.prototype) return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (pressedOutsideRef.current && isPointerOutside(e, dialog)) {
      closeDocModal();
    }
    pressedOutsideRef.current = false;
  };

  const handleCancel = (e: React.SyntheticEvent<HTMLDialogElement>) => {
    e.preventDefault();
    e.stopPropagation();
    closeDocModal();
  };

  const handleSectionAnchor = (e: React.MouseEvent<HTMLAnchorElement>, hash: string) => {
    if (typeof window === 'undefined') return;
    if (window.location.pathname !== '/') {
      if (onNavigateRoute) {
        e.preventDefault();
        onNavigateRoute('/');
        window.setTimeout(() => {
          document.querySelector(hash)?.scrollIntoView({ behavior: 'smooth' });
        }, 80);
      }
      return;
    }
    const target = document.querySelector(hash);
    if (target) {
      e.preventDefault();
      target.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <footer className="bg-[#F7F7F8] border-t border-black/[0.08] text-[#525252] text-xs pt-14 pb-10">
      <div className="w-full max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12">
        {/* Main 4-Column Architectural Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-10 lg:gap-8 pb-10">
          {/* Col 1: Brand, Positioning & Contacts */}
          <div className="lg:col-span-4 space-y-5">
            <a
              href="/"
              onClick={(e) => {
                if (onNavigateRoute && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                  e.preventDefault();
                  onNavigateRoute('/');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }
              }}
              className="inline-flex items-center gap-2.5 group"
            >
              <svg
                viewBox="0 0 32 32"
                aria-hidden="true"
                className="w-7 h-7 shrink-0 transition-transform duration-200 group-hover:scale-105"
              >
                <rect width="32" height="32" rx="8" fill="#0A0A0A" />
                <rect x="6.5" y="14" width="2.4" height="5.2" rx="1.2" fill="#FFFFFF" />
                <rect x="10.5" y="10.5" width="2.4" height="9.8" rx="1.2" fill="#FFFFFF" />
                <path
                  d="M14.8 15.2L18.4 20.9L25.4 10.2"
                  stroke="#6BFF91"
                  strokeWidth="2.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                />
              </svg>
              <span className="font-display text-[20px] font-bold tracking-[-0.045em] text-black leading-none">
                voxi<span className="text-[#737373]">.by</span>
              </span>
            </a>

            <p className="text-[13px] leading-[1.6] text-[#525252] max-w-xs">
              Голосовой ИИ-администратор для бизнеса в Беларуси. Подключение под ключ за 1–2 дня, 0 BYN/мес абонплата, 0.65 BYN/мин по факту.
            </p>

            <div className="space-y-1.5 text-[13px]">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <a
                  href={VOXI_CONTACTS.phoneTel}
                  className="font-mono font-semibold text-black hover:text-[#FE432A] transition-colors whitespace-nowrap"
                >
                  {VOXI_CONTACTS.phoneDisplay}
                </a>
                <a
                  href={VOXI_CONTACTS.emailMailto}
                  className="font-mono text-[#404040] hover:text-black transition-colors whitespace-nowrap"
                >
                  {VOXI_CONTACTS.email}
                </a>
              </div>
              <div className="text-[11.5px] text-[#737373]">
                Поддержка инженера ежедневно 09:00–21:00 (Минск)
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <a
                href={VOXI_CONTACTS.telegramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white border border-black/[0.08] hover:bg-black hover:text-white hover:border-black text-[12px] font-medium text-black transition-colors"
              >
                <TelegramIcon size={13} />
                <span>Telegram</span>
              </a>
              <a
                href={VOXI_CONTACTS.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white border border-black/[0.08] hover:bg-black hover:text-white hover:border-black text-[12px] font-medium text-black transition-colors"
              >
                <WhatsAppIcon size={13} />
                <span>WhatsApp</span>
              </a>
              <a
                href={VOXI_CONTACTS.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white border border-black/[0.08] hover:bg-black hover:text-white hover:border-black text-[12px] font-medium text-black transition-colors"
              >
                <InstagramIcon size={13} />
                <span>Instagram</span>
              </a>
            </div>
          </div>

          {/* Col 2: Product Navigation */}
          <nav aria-label="Разделы сайта" className="lg:col-span-2 space-y-3.5">
            <div className="font-mono text-[10.5px] uppercase tracking-[0.09em] text-[#737373] font-semibold">
              Продукт
            </div>
            <ul className="space-y-2.5 text-[13px]">
              <li>
                <a
                  href="/#how-it-works"
                  onClick={(e) => handleSectionAnchor(e, '#how-it-works')}
                  className="text-[#404040] hover:text-black transition-colors"
                >
                  Как это работает
                </a>
              </li>
              <li>
                <a
                  href="/#niches"
                  onClick={(e) => handleSectionAnchor(e, '#niches')}
                  className="text-[#404040] hover:text-black transition-colors"
                >
                  Сценарии по нишам
                </a>
              </li>
              <li>
                <a
                  href="/#pricing"
                  onClick={(e) => handleSectionAnchor(e, '#pricing')}
                  className="text-[#404040] hover:text-black transition-colors"
                >
                  Тарифы и оплата
                </a>
              </li>
              <li>
                <a
                  href="/#faq"
                  onClick={(e) => handleSectionAnchor(e, '#faq')}
                  className="text-[#404040] hover:text-black transition-colors"
                >
                  Вопросы и ответы
                </a>
              </li>
              {onOpenAuth && (
                <li>
                  <button
                    type="button"
                    onClick={onOpenAuth}
                    className="text-black font-medium hover:text-[#FE432A] transition-colors cursor-pointer"
                  >
                    Личный кабинет →
                  </button>
                </li>
              )}
            </ul>
          </nav>

          {/* Col 3: Industry Solutions (2 clean sub-columns) */}
          <nav aria-label="Отраслевые решения для бизнеса Беларуси" className="lg:col-span-4 space-y-3.5">
            <div className="font-mono text-[10.5px] uppercase tracking-[0.09em] text-[#737373] font-semibold">
              Отраслевые решения
            </div>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2.5 text-[13px]">
              {FOOTER_NICHE_LINKS.map((item) => (
                <li key={item.slug}>
                  <a
                    href={item.slug}
                    onClick={(e) => {
                      if (onNavigateRoute && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                        e.preventDefault();
                        onNavigateRoute(item.slug);
                      }
                    }}
                    className="text-[#404040] hover:text-black transition-colors"
                  >
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          {/* Col 4: Legal Docs & Payment Methods */}
          <div className="lg:col-span-2 space-y-3.5">
            <div className="font-mono text-[10.5px] uppercase tracking-[0.09em] text-[#737373] font-semibold">
              Документы
            </div>
            <ul className="space-y-2.5 text-[13px]">
              <li>
                <button
                  type="button"
                  onClick={() => openInternalDoc('offer')}
                  className="text-[#404040] hover:text-black transition-colors cursor-pointer text-left"
                >
                  Публичная оферта
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => openInternalDoc('privacy')}
                  className="text-[#404040] hover:text-black transition-colors cursor-pointer text-left"
                >
                  Политика ПДн (99‑З)
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => openInternalDoc('sla')}
                  className="text-[#404040] hover:text-black transition-colors cursor-pointer text-left"
                >
                  Регламент SLA
                </button>
              </li>
              {onOpenCookieSettings && (
                <li>
                  <button
                    type="button"
                    onClick={onOpenCookieSettings}
                    className="text-[#404040] hover:text-black transition-colors cursor-pointer text-left"
                  >
                    Настройки cookie
                  </button>
                </li>
              )}
            </ul>

            <div className="pt-2">
              <div className="text-[10.5px] font-mono text-[#737373] leading-relaxed">
                Оплата: безнал (р/с), bePaid, ЕРИП, БЕЛКАРТ, Visa, Mastercard
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Legal & Infrastructure Bar */}
        <div className="border-t border-black/[0.08] pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-[11.5px] text-[#737373]">
          <div>
            © 2026 Voxi.by · ИП Беляков Кирилл Олегович · УНП {VOXI_CONTACTS.unp} · г. Минск
          </div>
          <div className="font-mono text-[11px] text-[#737373]">
            Серверы и БД в РБ (hoster.by) · Закон РБ № 99‑З
          </div>
        </div>
      </div>

      {/* Native Accessible Legal / SLA Modal Dialog */}
      <dialog
        ref={dialogRef}
        {...({ closedby: 'any' } as React.DialogHTMLAttributes<HTMLDialogElement>)}
        aria-labelledby="legal-modal-title"
        onCancel={handleCancel}
        onClose={closeDocModal}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        className="w-[calc(100%-1.5rem)] max-w-lg rounded-[20px] bg-white border border-black/[0.1] shadow-2xl p-0 text-black backdrop:bg-black/60 backdrop:backdrop-blur-sm open:animate-fadeIn m-auto"
      >
        {activeDocModal && (
          <div>
            <div className="px-6 py-4 border-b border-black/[0.08] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <ShieldCheckIcon size={18} className="text-black shrink-0" aria-hidden="true" />
                <h2 id="legal-modal-title" className="text-sm font-semibold text-black">
                  {LEGAL_DOCS[activeDocModal].title}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Закрыть документ"
                onClick={closeDocModal}
                className="p-1.5 rounded-full text-[#666666] hover:text-black hover:bg-[#F5F5F5] transition-colors cursor-pointer"
              >
                <CloseCircleIcon size={18} />
              </button>
            </div>
            <div className="p-6 space-y-3 text-[13px] text-[#404040] leading-relaxed max-h-[65vh] overflow-y-auto">
              {LEGAL_DOCS[activeDocModal].content.map((paragraph, i) => (
                <p key={i}>{paragraph}</p>
              ))}
            </div>
            <div className="px-6 py-4 border-t border-black/[0.08] bg-[#F5F5F5] flex items-center justify-between gap-3">
              <span className="text-[11px] font-mono text-[#666666]">
                ИП Беляков К. О. · УНП 193991846 · г. Минск
              </span>
              <button
                type="button"
                onClick={closeDocModal}
                className="px-5 py-2 rounded-full bg-black hover:bg-[#222222] text-white text-xs font-medium transition-colors cursor-pointer"
              >
                Закрыть
              </button>
            </div>
          </div>
        )}
      </dialog>
    </footer>
  );
};
