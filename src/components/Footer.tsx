import React, { useState, useLayoutEffect, useRef } from 'react';
import { CloseCircleIcon, ShieldCheckIcon } from '@solar-icons/react/bold-duotone';
import { VOXI_CONTACTS, TelegramIcon, WhatsAppIcon, InstagramIcon } from '../lib/contacts';

export type LegalDocType = 'privacy' | 'offer' | 'sla';

interface FooterProps {
  onNavigateSection?: (sectionId: string) => void;
  externalDocModal?: LegalDocType | null;
  onCloseExternalDocModal?: () => void;
  onOpenCookieSettings?: () => void;
  onOpenAuth?: () => void;
}

export const LEGAL_DOCS: Record<LegalDocType, { title: string; content: string[] }> = {
  privacy: {
    title: 'Политика обработки персональных данных и файлов cookie (Закон РБ № 99-З)',
    content: [
      '1. Оператор обработки персональных данных пользователей платформы: Индивидуальный предприниматель Беляков Кирилл Олегович (УНП 193991846, Республика Беларусь, 220045, г. Минск, ул. Наполеона Орды, д. 11, кв. 58, e-mail: info@voxi.by). В отношении данных звонящих клиентов Заказчик (клиника, автошкола, СТО, салон) выступает оператором, а ИП Беляков К. О. — уполномоченным лицом по договору поручения во исполнение Закона Республики Беларусь от 07.05.2021 № 99-З «О защите персональных данных».',
      '2. Состав, цели и минимизация данных (включая медицинские центры): при использовании платформы обрабатываются email, наименование организации/ИП, телефон, а также передаваемые при звонке номер абонента, аудиопоток и текстовая расшифровка диалога исключительно для записи клиента на услугу и формирования заявки в CRM Заказчика. В приветствии бот явно сообщает, что звонок принимает голосовой ИИ-ассистент и разговор записывается. Для медицинских организаций рекомендуется ограничивать сбор только именем, контактным телефоном и временем записи (без запроса диагнозов и специальных персональных данных о здоровье).',
      '3. Схема обработки речи, хранение в РБ и трансграничная передача (ст. 9 Закона № 99-З): основная база данных платформы, учётные записи, карточки заявок и журналы расшифровок хранятся на сервере в Республике Беларусь с логической изоляцией аккаунтов (tenant isolation) и шифрованием TLS 1.3. Срок хранения журналов и расшифровок вызовов в личном кабинете составляет 90 календарных дней с последующим автоматическим удалением. Потоковое распознавание, диалог и синтез речи в телефонной линии в реальном времени выполняются по шифрованному протоколу TLS 1.3 через облачный голосовой контур Vapi.ai и его субподрядчиков (Deepgram Nova-2, OpenAI GPT-4o-mini/GPT-4o, ElevenLabs Flash v2.5, Cartesia; интерактивное веб-демо на сайте использует Yandex SpeechKit) без использования аудиоданных Заказчика для дообучения моделей, в соответствии с требованиями ст. 9 Закона РБ № 99-З и минимизацией передаваемых ПДн.',
      '4. Права субъектов персональных данных: субъект вправе в любое время отозвать согласие, запросить информацию об обработке своих данных, потребовать их изменения или досрочного удаления, направив обращение на info@voxi.by либо через функцию удаления в личном кабинете. Запрос исполняется в срок до 15 календарных дней (удаление записей звонков — в течение 24 часов).',
      '5. Обработка файлов cookie: сайт использует технические (обязательные) файлы cookie и локальное хранилище браузера для обеспечения авторизации, информационной безопасности и сохранения пользовательского выбора (срок хранения — до 12 месяцев). Функциональные и аналитические файлы cookie обрабатываются исключительно при наличии согласия пользователя и могут быть отключены в любой момент через кнопку «Настройки файлов cookie» в нижней части страницы.',
    ],
  },
  offer: {
    title: 'Публичный договор (оферта) возмездного оказания услуг',
    content: [
      '1. Исполнитель — Индивидуальный предприниматель Беляков Кирилл Олегович, зарегистрированный Минским горисполкомом в Едином государственном регистре юридических лиц и индивидуальных предпринимателей за № 193991846 (адрес: Республика Беларусь, г. Минск, ул. Наполеона Орды, д. 11, кв. 58), публикует настоящий Публичный договор (ст. 396, 405 ГК РБ) об оказании услуг доступа к программной платформе голосовых ИИ-администраторов Voxi.by (ОКЭД 62010).',
      '2. Акцепт оферты осуществляется путём подачи заявки на подключение под ключ на сайте voxi.by и/или использования программной платформы Voxi.by с фиксацией УНП юридического лица или индивидуального предпринимателя Заказчика. Инженерная настройка голосового ИИ-перехватчика под ключ и ежемесячная абонентская плата составляют 0 BYN/мес.',
      '3. Порядок расчётов и тарификации (защищённая постоплата): стоимость услуг определяется в белорусских рублях (BYN) без НДС (Исполнитель применяет режим налогообложения без уплаты НДС согласно НК РБ). Действует единый тариф постоплаты по факту — 0.65 BYN/мин без НДС: гудки до ответа, короткие сбросы до 5 секунд и автоответчики стоят 0 BYN; состоявшиеся вызовы тарифицируются посекундно с точностью до 0,01 мин (после минимального порога 15 секунд на звонок, не более 3,5 минут на один перехваченный разговор и с антиспам-защитой до 3 вызовов в час с одного номера). Для защиты бюджета Заказчика установлен порог постоплаты (кредитный лимит) 100,00 BYN: если за месяц сумма меньше порога — счёт выставляется 1-го числа в 00:05 со сроком оплаты 7 календарных дней; при достижении порога 100,00 BYN внутри месяца руководителю направляется SMS со ссылкой на оплату текущего счёта в 1 клик. Оплата принимается через bePaid (ООО «ИКомЧардж») картами БЕЛКАРТ, Visa, Mastercard и через ЕРИП.',
      '4. Закрывающие документы: по итогам отчётного месяца (либо по факту исполнения обязательств) для резидентов РБ оформляется первичный учётный документ — односторонний акт оказанных услуг (составляемый единолично в соответствии с постановлением Министерства финансов Республики Беларусь от 12.02.2018 № 13).',
    ],
  },
  sla: {
    title: 'Соглашение об уровне качества обслуживания (доступность 99,9%)',
    content: [
      '1. Целевой показатель доступности облачной платформы Voxi.by и маршрутизации телефонных линий для номеров всех областей РБ составляет не менее 99,9% времени в расчётном месяце (за исключением плановых работ в ночное окно 03:00–05:00 по минскому времени).',
      '2. Пропускная способность и время отклика: базовые тарифы поддерживают до 10 одновременных (параллельных) телефонных вызовов на подключённый номер (расширение лимита для сетей предоставляется по запросу). Снятие трубки происходит с первого гудка (до 1 сек), расчётная задержка голосового ответа после завершения фразы абонента (End-of-Speech Latency) составляет 450–650 мс (~0.5 сек).',
      '3. Отказоустойчивость: при превышении таймаута ответа облачного узла или занятости всех параллельных каналов входящий вызов автоматически переадресуется на резервный телефонный номер администратора Заказчика.',
      '4. Техническая поддержка пользователей осуществляется по электронной почте info@voxi.by, по телефону +375 (29) 138-71-50 и в Telegram (@voxi_manager) ежедневно с 09:00 до 21:00 (среднее время первичной реакции — до 15 минут).',
    ],
  },
};

export const Footer: React.FC<FooterProps> = ({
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
        sla: 'Соглашение об уровне сервиса (SLA 99.9%) — Voxi.by',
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
      <div className="w-full max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12">
        <div className="border-t border-black/[0.08] pt-6 flex flex-col xl:flex-row xl:items-center justify-between gap-3 text-[11px] text-[#737373]">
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
              99‑З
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
              Гарантия 99,9% (SLA)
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
