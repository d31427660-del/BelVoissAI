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
      '2. Правовые основания, уведомление о записи и альтернативный канал связи: голосовое сообщение в начале вызова («вам отвечает голосовой ассистент, разговор записывается, для связи с сотрудником скажите „соедините с менеджером“») обеспечивает прозрачное информирование абонента и возможность немедленного переключения на живого сотрудника без взаимодействия с ИИ. Поскольку аудиопоток в реальном времени обрабатывается с привлечением зарубежных облачных субпроцессоров, Заказчик как Оператор самостоятельно определяет надлежащее правовое основание обработки и трансграничной передачи ПДн в соответствии со ст. 5, 6 и 9 Закона № 99-З (включая получение информированного согласия при необходимости и отражение перечня подрядчиков в локальной Политике ПДн Заказчика). Медицинским организациям запрещается настраивать сбор диагнозов, анамнеза и иных специальных ПДн о состоянии здоровья по телефону.',
      '3. Локализация журнала заявок в РБ и перечень субпроцессоров: база данных личного кабинета, карточки лидов, текстовые сводки и счета размещаются на сервере в Республике Беларусь (ООО «Надежные программы» / hoster.by, г. Минск) с логической изоляцией аккаунтов и автоматическим удалением журналов вызовов через 90 календарных дней (либо в течение 24 часов по запросу). Постоянная запись и хранение аудиофайлов звонков в зарубежном облаке отключены (recordingEnabled: false). Для потоковой обработки речи в реальном времени по шифрованному протоколу TLS 1.3 привлекаются субпроцессоры: Vapi Inc. (США — SIP-маршрутизация и оркестрация вызова), Deepgram Inc. (США — потоковое распознавание речи), OpenAI OpCo LLC (США — языковая модель диалога), ElevenLabs Inc. / Cartesia AI (США / ЕС — потоковый синтез речи); интерактивное веб-демо в браузере на сайте использует ООО «Яндекс.Облако» / Yandex SpeechKit и YandexGPT API (РФ); приём платежей осуществляет ООО «ИКомЧардж» / bePaid (Республика Беларусь). Используются коммерческие платные API-тарифы провайдеров, условия которых (Commercial API Data Usage Policies) исключают использование передаваемых по API данных для дообучения публичных моделей.',
      '4. Права субъектов персональных данных: субъект ПДн вправе запросить информацию об обработке своих данных, потребовать их изменения, блокирования или досрочного удаления, направив обращение Оператору либо на info@voxi.by (удаление записей из кабинета в РБ выполняется в течение 24 часов, ответ на обращение — в срок до 15 календарных дней).',
      '5. Обработка файлов cookie: сайт использует технические (обязательные) файлы cookie для авторизации, защиты от CSRF и сохранения пользовательского выбора (до 12 месяцев). Опциональные файлы cookie применяются только с согласия посетителя и управляются через кнопку «Настройки файлов cookie» в футере.',
    ],
  },
  offer: {
    title: 'Публичный договор (оферта) возмездного оказания услуг',
    content: [
      '1. Исполнитель — Индивидуальный предприниматель Беляков Кирилл Олегович, зарегистрированный Минским горисполкомом в ЕГР за № 193991846 (Республика Беларусь, 220045, г. Минск, ул. Наполеона Орды, д. 11, кв. 58), публикует настоящий Публичный договор (ст. 396, 405 ГК РБ) об оказании услуг доступа к программной платформе голосовых ИИ-администраторов Voxi.by (ОКЭД 62010).',
      '2. Порядок подключения и свободный отказ от услуг: акцепт оферты осуществляется путём подачи заявки на сайте voxi.by и/или начала использования личного кабинета с фиксацией УНП Заказчика. Первичная инженерная настройка сценария за 1–2 рабочих дня и ежемесячная абонентская плата составляют 0,00 BYN. Обязательный минимальный срок использования отсутствует: Заказчик вправе в любой день приостановить или прекратить приём звонков без штрафов и неустоек (переключателем паузы в кабинете либо отключением переадресации на своём номере), оплатив только фактически потреблённые секунды.',
      '3. Тарификация, пороги 80 / 100 BYN и услуги связи операторов: расчёты производятся в белорусских рублях (BYN) без НДС (Исполнитель применяет режим налогообложения без уплаты НДС согласно НК РБ; входящий НДС для плательщиков НДС не выделяется). Единая ставка постоплаты составляет 0,65 BYN за минуту. Гудки до ответа, автоответчики и короткие вызовы длительностью до 5 секунд включительно не тарифицируются (0,00 BYN). Начиная с 6-й секунды действует посекундная тарификация (длительность в секундах / 60 × 0,65 BYN, без минимального 15-секундного интервала). Максимальная длительность одного автоматического диалога ограничена 5 минутами с предварительной голосовой фразой завершения. При использовании условной переадресации с SIM-карты Заказчик самостоятельно оплачивает переадресованные соединения своему оператору связи по тарифу SIM-карты (при прямом SIP-подключении облачной АТС плата за переадресацию отсутствует). На отметке 80,00 BYN текущего счёта руководителю направляется предупреждающее SMS со ссылкой оплаты в 1 клик без остановки линии; при достижении защитного порога 100,00 BYN без оплаты приём вызовов временно ставится на паузу до погашения счёта. По итогам месяца счёт выставляется 1-го числа со сроком оплаты 7 календарных дней через bePaid (ЕРИП, БЕЛКАРТ, Visa, Mastercard).',
      '4. Закрывающие документы: по итогам отчётного месяца оформляется первичный учётный документ — односторонний акт оказанных услуг, составляемый единолично в соответствии с постановлением Министерства финансов Республики Беларусь от 12.02.2018 № 13.',
    ],
  },
  sla: {
    title: 'Регламент доступности и отказоустойчивости (SLA)',
    content: [
      '1. Целевой ориентир доступности и отсутствие платы за простой: целевой эксплуатационный ориентир доступности облачной инфраструктуры маршрутизации составляет 99,5%–99,9% времени в расчётном месяце (за исключением плановых ночных работ 03:00–05:00 по минскому времени и регламентных работ внешних провайдеров связи/ИИ). Поскольку ежемесячная абонентская плата составляет 0,00 BYN/мес, а тарификация ведётся исключительно по факту состоявшихся диалогов, в случае временной недоступности внешних облачных сервисов плата с Заказчика не взимается.',
      '2. Скорость ответа и пропускная способность: при прямом SIP-подключении облачной АТС снятие трубки выполняется с первого гудка (до 1 сек); при условной переадресации с SIM-карты вызов поступает на шлюз согласно правилу переадресации Заказчика (сразу при занятости/в нерабочее время либо после 10–12 секунд неответа). Типичная задержка ответа на реплику абонента в телефонной линии составляет около 1 секунды (0,8–1,3 сек). Базовая линия поддерживает до 10 одновременных вызовов.',
      '3. Сценарий работы при сбое внешнего провайдера (Failover): платформа интегрирует облачные речевые узлы (Vapi, Deepgram, OpenAI, ElevenLabs). Если внешний ИИ-узел не отвечает в течение таймаута соединения или все параллельные каналы заняты, входящий звонок не тарифицируется у Voxi.by и автоматически остаётся на основной телефонной линии Заказчика либо переводится на указанный резервный номер сотрудника.',
      '4. Инженерная поддержка: сопровождение клиентов, корректировка прайс-листа и сценариев осуществляются по e-mail info@voxi.by, телефону +375 (29) 138-71-50 и в Telegram (@voxi_manager) ежедневно с 09:00 до 21:00.',
    ],
  },
};

export const Footer: React.FC<FooterProps> = ({
  onNavigateRoute,
  externalDocModal,
  onCloseExternalDocModal,
  onOpenCookieSettings,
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

  return (
    <footer className="bg-white text-[#666666] text-xs pb-10">
      <div className="w-full max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 space-y-6">
        {/* Crawl-Friendly Industry Landing Links */}
        <nav
          aria-label="Отраслевые решения для бизнеса Беларуси"
          className="border-t border-black/[0.08] pt-6 flex flex-wrap items-center gap-x-2 gap-y-2"
        >
          <span className="font-mono text-[10.5px] uppercase tracking-[0.09em] text-[#737373] mr-1">
            По сферам:
          </span>
          {FOOTER_NICHE_LINKS.map((item) => (
            <a
              key={item.slug}
              href={item.slug}
              onClick={(e) => {
                if (onNavigateRoute && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                  e.preventDefault();
                  onNavigateRoute(item.slug);
                }
              }}
              className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#F5F5F5] hover:bg-black hover:text-white text-[11.5px] text-[#404040] transition-colors whitespace-nowrap"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="border-t border-black/[0.08] pt-5 flex flex-col xl:flex-row xl:items-center justify-between gap-3 text-[11px] text-[#737373]">
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
            <span className="whitespace-nowrap">
              © 2026 Voxi.by · ИП Беляков К. О. (УНП {VOXI_CONTACTS.unp})
            </span>
            <a
              href={VOXI_CONTACTS.phoneTel}
              className="inline-flex items-center min-h-[44px] sm:min-h-0 px-1 sm:px-0 font-mono text-black font-medium hover:underline whitespace-nowrap"
            >
              {VOXI_CONTACTS.phoneDisplay}
            </a>
            <a
              href={VOXI_CONTACTS.emailMailto}
              className="inline-flex items-center min-h-[44px] sm:min-h-0 px-1 sm:px-0 font-mono text-black hover:underline whitespace-nowrap"
            >
              {VOXI_CONTACTS.email}
            </a>
            <a
              href={VOXI_CONTACTS.telegramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 min-h-[44px] sm:min-h-0 px-1 sm:px-0 text-black hover:underline whitespace-nowrap"
            >
              <TelegramIcon size={12} />
              <span>{VOXI_CONTACTS.telegramHandle}</span>
            </a>
            <a
              href={VOXI_CONTACTS.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 min-h-[44px] sm:min-h-0 px-1 sm:px-0 text-black hover:underline whitespace-nowrap"
            >
              <WhatsAppIcon size={12} />
              <span>WhatsApp</span>
            </a>
            <a
              href={VOXI_CONTACTS.instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 min-h-[44px] sm:min-h-0 px-1 sm:px-0 text-black hover:underline whitespace-nowrap"
            >
              <InstagramIcon size={12} />
              <span>{VOXI_CONTACTS.instagramHandle}</span>
            </a>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-mono text-[10px] text-[#595959] whitespace-nowrap">
              bePaid · ЕРИП · БЕЛКАРТ · Visa · MC
            </span>
            <button
              type="button"
              onClick={() => openInternalDoc('privacy')}
              className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 px-1.5 sm:px-0 hover:text-black transition-colors cursor-pointer whitespace-nowrap"
            >
              Политика ПДн (99‑З)
            </button>
            {onOpenCookieSettings && (
              <button
                type="button"
                onClick={onOpenCookieSettings}
                className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 px-1.5 sm:px-0 hover:text-black transition-colors cursor-pointer whitespace-nowrap"
              >
                Настройки файлов cookie
              </button>
            )}
            <button
              type="button"
              onClick={() => openInternalDoc('offer')}
              className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 px-1.5 sm:px-0 hover:text-black transition-colors cursor-pointer whitespace-nowrap"
            >
              Оферта
            </button>
            <button
              type="button"
              onClick={() => openInternalDoc('sla')}
              className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 px-1.5 sm:px-0 hover:text-black transition-colors cursor-pointer whitespace-nowrap"
            >
              Регламент доступности (SLA)
            </button>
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
