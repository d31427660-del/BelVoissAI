import React, { useState, useEffect, useRef } from 'react';
import {
  PlayIcon,
  PauseIcon,
  ArrowRightUpIcon,
  AltArrowLeftIcon,
  AltArrowRightIcon,
  CheckCircleIcon,
} from '@solar-icons/react/bold-duotone';
import { VoiceSimulator } from '../../lib/speechSynth';
import { BusinessNiche, VoiceId } from '../../types';

interface NicheScenariosProps {
  onTestNiche: (niche: BusinessNiche) => void;
  onOpenAuth: () => void;
  onNavigateRoute?: (path: string) => void;
}

interface EditorialNicheCard {
  cardId: string;
  demoNiche: BusinessNiche;
  seoSlug: string;
  watermark: string;
  cardBg: string;
  watermarkFg: string;
  footerFg: string;
  tileType: 'obsidian' | 'graph-paper' | 'forest' | 'clean-white';
  tiltClass: string;
  footerLeft: string;
  footerRight: string;
  tileLabel: string;
  tileHeadline: string;
  tileNote: string;
  voice: VoiceId;
  audioPhrase: string;
  tasks: string[];
  company: string;
}

const EDITORIAL_CARDS: EditorialNicheCard[] = [
  {
    cardId: 'sto',
    demoNiche: 'auto_service',
    seoSlug: '/sto',
    watermark: 'Автосервис',
    cardBg: '#FE432A',
    watermarkFg: '#FFAAC7',
    footerFg: '#FFFFFF',
    tileType: 'obsidian',
    tiltClass: '-rotate-[2.1deg]',
    footerLeft: 'АВТОСЕРВИСЫ И СТО',
    footerRight: 'ОТ 35 BYN · ТО',
    tileLabel: 'ПРИМЕР · АВТОСЕРВИС',
    tileHeadline: 'Диагностика, ТО и запись на подъёмник',
    tileNote: 'Пока мастера в ремзоне — подхватывает звонки (отклик ~1 сек) и бронирует бокс.',
    voice: 'maxim',
    audioPhrase:
      'Стоимость диагностики и обслуживания в нашем СТО — от тридцати пяти белорусских рублей, а при ремонте диагностика бесплатна. Есть рассрочка по Халве.',
    company: 'Сценарий 01/10 · Автосервисы и СТО (Минск и регионы РБ)',
    tasks: [
      'Запись на замену масла, колодок, ТО и диагностику подвески',
      'Точные базовые цены в BYN и уточнение марки и года авто',
      'Передача готовой карточки мастеру-приёмщику в Telegram и YCLIENTS',
    ],
  },
  {
    cardId: 'shinomontazh',
    demoNiche: 'auto_service',
    seoSlug: '/shinomontazh',
    watermark: 'Шиномонтаж',
    cardBg: '#1E1E22',
    watermarkFg: '#D8E738',
    footerFg: '#FFFFFF',
    tileType: 'clean-white',
    tiltClass: 'rotate-[1.7deg]',
    footerLeft: 'ШИНОМОНТАЖ И ДЕТЕЙЛИНГ',
    footerRight: 'R15–R21 · ДО 10 ЛИНИЙ',
    tileLabel: 'ПРИМЕР · ШИНОМОНТАЖ',
    tileHeadline: 'Переобувка без сигнала «занято» в пик сезона',
    tileNote: 'Принимает до 10 звонков одновременно, уточняет радиус дисков и бронирует пост.',
    voice: 'maxim',
    audioPhrase:
      'Да, сегодня на восемнадцать тридцать свободен второй бокс. Назовите марку автомобиля, и я забронирую время за вами.',
    company: 'Сценарий 02/10 · Шиномонтаж, автомойки и детейлинг',
    tasks: [
      'Приём шквала звонков в сезон первого снега (до 10 линий параллельно)',
      'Уточнение радиуса колёс (R15–R21), типа кузова и балансировки',
      'Вечерняя запись на химчистку, полировку и защитную плёнку',
    ],
  },
  {
    cardId: 'stomatologiya',
    demoNiche: 'medical_clinic',
    seoSlug: '/stomatologiya',
    watermark: 'Стоматология',
    cardBg: '#1C3B36',
    watermarkFg: '#6BFF91',
    footerFg: '#FFFFFF',
    tileType: 'forest',
    tiltClass: '-rotate-[1.6deg]',
    footerLeft: 'СТОМАТОЛОГИИ РБ',
    footerRight: 'БЕЗ МЕДСОВЕТОВ',
    tileLabel: 'ПРИМЕР · СТОМАТОЛОГИЯ',
    tileHeadline: 'Острая боль, гигиена и КЛКТ без диагнозов',
    tileNote: 'Только свободные слоты, прайс в BYN и ДМС. Сложные жалобы переводятся на регистратуру.',
    voice: 'anna',
    audioPhrase:
      'Первичная консультация врача-стоматолога с планом лечения стоит сорок пять белорусских рублей, 3D-снимок делаем на месте за пятьдесят рублей.',
    company: 'Сценарий 03/10 · Стоматология и ортодонтия (строго без медрекомендаций)',
    tasks: [
      'Приоритетная запись при острой боли и на профгигиену Air-Flow',
      'Консультация по прейскуранту в BYN и полисам ДМС (Белгосстрах, ТАСК)',
      'Сбор только имени, телефона и времени без диагнозов и анамнеза',
    ],
  },
  {
    cardId: 'klinika',
    demoNiche: 'medical_clinic',
    seoSlug: '/klinika',
    watermark: 'Медцентры',
    cardBg: '#0F2942',
    watermarkFg: '#8ECAE6',
    footerFg: '#FFFFFF',
    tileType: 'clean-white',
    tiltClass: 'rotate-[1.9deg]',
    footerLeft: 'МЕДЦЕНТРЫ И АНАЛИЗЫ',
    footerRight: 'УЗИ · ВРАЧИ · ДМС',
    tileLabel: 'ПРИМЕР · МЕДЦЕНТР',
    tileHeadline: 'Разгрузка регистратуры в утренний час пик',
    tileNote: 'Записывает на УЗИ, анализы и приём врачей 24/7, переводя нестандартные случаи на людей.',
    voice: 'anna',
    audioPhrase:
      'При острой боли мы принимаем без очереди! Сегодня в семнадцать сорок пять есть окно у хирурга-терапевта. Записать вас на это время?',
    company: 'Сценарий 04/10 · Частные медцентры, лаборатории и ветклиники',
    tasks: [
      'Круглосуточная запись к профильным врачам, на УЗИ и сдачу анализов',
      'Ответы по правилам подготовки к исследованиям и работе по страховкам',
      'Автоматический возврат вызова на регистратуру при занятости или сбое',
    ],
  },
  {
    cardId: 'avtoshkola',
    demoNiche: 'driving_school',
    seoSlug: '/avtoshkola',
    watermark: 'Автошкола',
    cardBg: '#0225AC',
    watermarkFg: '#FFAAC7',
    footerFg: '#FFFFFF',
    tileType: 'graph-paper',
    tiltClass: '-rotate-[1.8deg]',
    footerLeft: 'АВТОШКОЛЫ РБ',
    footerRight: '1 050 BYN · КАТ. B',
    tileLabel: 'ПРИМЕР · АВТОШКОЛА',
    tileHeadline: 'КУРС 1 050 BYN · ВЕЧЕРНЯЯ ГРУППА',
    tileNote: 'Консультации по графикам, рассрочке, медкомиссии и запись на вводное занятие.',
    voice: 'anna',
    audioPhrase:
      'Полный курс обучения стоит тысячу пятьдесят белорусских рублей. Мы оформляем беспроцентную рассрочку на четыре платежа без справок о доходах.',
    company: 'Сценарий 05/10 · Автошколы и мотошколы Беларуси',
    tasks: [
      'Ответы по цене курса в BYN, топливу и этапам беспроцентной рассрочки',
      'Подбор утренней, вечерней или группы выходного дня по филиалу',
      'Запись на вводное занятие с отправкой памятки по медкомиссии в SMS',
    ],
  },
  {
    cardId: 'salon-krasoty',
    demoNiche: 'beauty_salon',
    seoSlug: '/salon-krasoty',
    watermark: 'Салоны',
    cardBg: '#161616',
    watermarkFg: '#D8E738',
    footerFg: '#FFFFFF',
    tileType: 'obsidian',
    tiltClass: 'rotate-[1.6deg]',
    footerLeft: 'САЛОНЫ И БАРБЕРШОПЫ',
    footerRight: 'YCLIENTS · 24/7',
    tileLabel: 'ПРИМЕР · САЛОН КРАСОТЫ',
    tileHeadline: 'Стрижка, маникюр и прямая запись в YCLIENTS',
    tileNote: 'Проверяет свободные окна мастеров прямо во время разговора и отправляет SMS-визитку.',
    voice: 'anna',
    audioPhrase:
      'Комплекс мужская стрижка плюс моделирование бороды с горячим полотенцем стоит 85 рублей. Кофе или сидр для вас бесплатно!',
    company: 'Сценарий 06/10 · Салоны красоты, барбершопы, студии маникюра и СПА',
    tasks: [
      'Онлайн-проверка свободных слотов и бронирование к мастеру в YCLIENTS',
      'Точные цены на стрижки, сложное окрашивание, маникюр и уход в BYN',
      'Приём поздних вечерних звонков после закрытия салона в 21:00',
    ],
  },
  {
    cardId: 'remont-okon-dverey',
    demoNiche: 'custom',
    seoSlug: '/remont-okon-dverey',
    watermark: 'Ремонт',
    cardBg: '#DFD5CB',
    watermarkFg: '#1C3B36',
    footerFg: '#000000',
    tileType: 'clean-white',
    tiltClass: '-rotate-[2deg]',
    footerLeft: 'ОКНА ПВХ · КУХНИ · РЕМОНТ',
    footerRight: 'ЗАПИСЬ НА ЗАМЕР',
    tileLabel: 'ПРИМЕР · ОКНА И МЕБЕЛЬ',
    tileHeadline: 'Заявки на бесплатный выезд замерщика',
    tileNote: 'Принимает обращения, пока мастера работают на объекте или едут за рулём.',
    voice: 'maxim',
    audioPhrase:
      'Договорились! Я зафиксировал ваш номер и отправил карточку руководителю в Телеграм. Вам перезвонят завтра ровно в девять тридцать.',
    company: 'Сценарий 07/10 · Окна ПВХ, двери, потолки, кухни на заказ и ремонт',
    tasks: [
      'Сбор параметров объекта, района выезда и удобного времени для замера',
      'Озвучивание базовых цен «от … BYN» и условий рассрочки без фантазий',
      'Мгновенная карточка горячего лида в Telegram, Bitrix24 или amoCRM',
    ],
  },
  {
    cardId: 'klining-uslugi',
    demoNiche: 'custom',
    seoSlug: '/klining-uslugi',
    watermark: 'Клининг',
    cardBg: '#1D7426',
    watermarkFg: '#D8E738',
    footerFg: '#FFFFFF',
    tileType: 'obsidian',
    tiltClass: 'rotate-[1.8deg]',
    footerLeft: 'КЛИНИНГ И ХИМЧИСТКА',
    footerRight: 'РАСЧЁТ ПО М²',
    tileLabel: 'ПРИМЕР · КЛИНИНГ',
    tileHeadline: 'Уборка квартир, химчистка диванов и сервис',
    tileNote: 'Уточняет площадь, число окон и бронирует выезд бригады на выходные.',
    voice: 'anna',
    audioPhrase:
      'Принято! Я уже передала ваш номер в Телеграм старшему менеджеру с пометкой позвонить ровно в девять тридцать утра.',
    company: 'Сценарий 08/10 · Клининг, химчистка мебели и ремонт бытовой техники',
    tasks: [
      'Уточнение комнатности / м², типа уборки (генеральная, после ремонта) и окон',
      'Ориентировочный расчёт стоимости по вашему прайсу в BYN',
      'Фиксация адреса и даты выезда бригады без отвлечения сотрудников',
    ],
  },
  {
    cardId: 'nedvizhimost-otdyh',
    demoNiche: 'custom',
    seoSlug: '/nedvizhimost-otdyh',
    watermark: 'Усадьбы',
    cardBg: '#2C1E18',
    watermarkFg: '#F5CBA7',
    footerFg: '#FFFFFF',
    tileType: 'graph-paper',
    tiltClass: '-rotate-[1.5deg]',
    footerLeft: 'АГРОУСАДЬБЫ И АРЕНДА',
    footerRight: 'БРОНЬ 24/7',
    tileLabel: 'ПРИМЕР · ЗАГОРОДНЫЙ ОТДЫХ',
    tileHeadline: 'БРОНЬ ДОМОВ, БАНЬ И КВАРТИР НА СУТКИ',
    tileNote: 'Фиксирует даты заезда, число гостей и передаёт готовую бронь владельцу.',
    voice: 'anna',
    audioPhrase:
      'Уже отправляю! В течение десяти секунд вам придет сообщение с точным адресом, точкой на карте и актуальным прайс-листом в белорусских рублях.',
    company: 'Сценарий 09/10 · Агроусадьбы, базы отдыха, отели и агентства недвижимости',
    tasks: [
      'Круглосуточный приём запросов на даты заезда, число гостей и баню/беседку',
      'Ответы по ценам буднего и выходного дня, правилам заезда и залога',
      'Нулевые расходы в несезон (абонплата — 0 BYN/мес, оплата по факту)',
    ],
  },
  {
    cardId: 'dostavka-torgovlya',
    demoNiche: 'custom',
    seoSlug: '/dostavka-torgovlya',
    watermark: 'Доставка',
    cardBg: '#D8E738',
    watermarkFg: '#1C3B36',
    footerFg: '#000000',
    tileType: 'obsidian',
    tiltClass: 'rotate-[2deg]',
    footerLeft: 'ДОСТАВКА · ЦВЕТЫ · МАГАЗИНЫ',
    footerRight: 'ДО 10 ЗВОНКОВ СРАЗУ',
    tileLabel: 'ПРИМЕР · ДОСТАВКА И МАГАЗИН',
    tileHeadline: 'Приём заказов в праздничные и вечерние пики',
    tileNote: 'Оформляет доставку букетов, воды и товаров, когда телефон разрывается от звонков.',
    voice: 'maxim',
    audioPhrase:
      'Готово! Отправил вам SMS-визитку с адресом, картой проезда и ценами в белорусских рублях.',
    company: 'Сценарий 10/10 · Цветочные салоны, доставка воды, еды и интернет-магазины',
    tasks: [
      'Обработка до 10 одновременных звонков в праздники и часы пик без очередей',
      'Сбор состава заказа, адреса получателя, времени доставки и способа оплаты',
      'Мгновенная передача заказа сборщикам и курьерам в Telegram и CRM',
    ],
  },
];

export const NicheScenarios: React.FC<NicheScenariosProps> = ({
  onTestNiche,
  onOpenAuth,
  onNavigateRoute,
}) => {
  const [selectedCardId, setSelectedCardId] = useState<string>('sto');
  const [playingCardId, setPlayingCardId] = useState<string | null>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return () => {
      VoiceSimulator.stop();
    };
  }, []);

  const activeIndex = Math.max(
    0,
    EDITORIAL_CARDS.findIndex((c) => c.cardId === selectedCardId)
  );
  const activeCard = EDITORIAL_CARDS[activeIndex] || EDITORIAL_CARDS[0];

  const handlePlay = (card: EditorialNicheCard, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedCardId(card.cardId);

    if (playingCardId === card.cardId) {
      VoiceSimulator.stop();
      setPlayingCardId(null);
      return;
    }

    VoiceSimulator.unlock();
    VoiceSimulator.stop();
    setPlayingCardId(card.cardId);
    VoiceSimulator.speak(
      card.audioPhrase,
      card.voice,
      () => setPlayingCardId(card.cardId),
      () => setPlayingCardId(null)
    );
  };

  const scrollCarousel = (dir: -1 | 1) => {
    scrollerRef.current?.scrollBy({
      left: dir * 439,
      behavior: 'smooth',
    });
  };

  return (
    <section id="scenarios" className="relative bg-white py-20 lg:py-28 scroll-mt-24 overflow-x-clip">
      <div className="w-full max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 text-center">
        <h2 className="font-display font-bold text-black text-[50px] sm:text-[88px] lg:text-[124px] leading-[0.94] tracking-[-0.048em]">
          Сценарии
          <br />
          по нишам
        </h2>
        <p className="mt-6 max-w-[540px] mx-auto text-[15px] sm:text-[17px] leading-[1.45] font-medium text-black">
          10 готовых отраслевых решений в карусели ниже — и индивидуальная настройка под любую сферу услуг и продаж в Беларуси.
        </p>

        {/* Minimal Carousel Arrows + Counter */}
        <div className="mt-8 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => scrollCarousel(-1)}
            aria-label="Предыдущие сценарии"
            className="w-10 h-10 rounded-full border border-black/[0.12] bg-white hover:bg-black hover:text-white text-black inline-flex items-center justify-center transition-colors cursor-pointer"
          >
            <AltArrowLeftIcon size={17} />
          </button>
          <span className="font-mono text-[11.5px] font-semibold text-[#525252] tabular-nums min-w-[58px]">
            {String(activeIndex + 1).padStart(2, '0')} / {EDITORIAL_CARDS.length}
          </span>
          <button
            type="button"
            onClick={() => scrollCarousel(1)}
            aria-label="Следующие сценарии"
            className="w-10 h-10 rounded-full border border-black/[0.12] bg-white hover:bg-black hover:text-white text-black inline-flex items-center justify-center transition-colors cursor-pointer"
          >
            <AltArrowRightIcon size={17} />
          </button>
        </div>
      </div>

      {/* Horizontal Overflowing 10-Card Editorial Carousel */}
      <div className="relative mt-10 lg:mt-12">
        <div
          ref={scrollerRef}
          className="flex gap-6 overflow-x-auto voxi-no-scrollbar snap-x snap-mandatory pl-5 sm:pl-8 lg:pl-12 pr-12 pb-6"
        >
          {EDITORIAL_CARDS.map((card) => {
            const isSelected = card.cardId === selectedCardId;
            const isPlaying = playingCardId === card.cardId;

            return (
              <div
                key={card.cardId}
                role="button"
                tabIndex={0}
                onClick={() => setSelectedCardId(card.cardId)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedCardId(card.cardId);
                  }
                }}
                style={{ backgroundColor: card.cardBg }}
                className={`group relative shrink-0 snap-start w-[310px] sm:w-[390px] lg:w-[415px] h-[470px] sm:h-[540px] lg:h-[558px] rounded-[24px] p-6 flex flex-col justify-between overflow-hidden cursor-pointer transition-transform duration-300 ${
                  isSelected ? 'ring-2 ring-black ring-offset-4 ring-offset-white' : ''
                }`}
              >
                <div
                  aria-hidden="true"
                  style={{ color: card.watermarkFg }}
                  className="pointer-events-none select-none absolute inset-x-[-24px] top-1/2 -translate-y-1/2 text-center font-display text-[86px] sm:text-[108px] font-bold leading-none tracking-[-0.05em] whitespace-nowrap opacity-90"
                >
                  {card.watermark}
                </div>

                <div className="relative z-10 flex items-center justify-between gap-2">
                  <a
                    href={card.seoSlug}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (onNavigateRoute && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                        e.preventDefault();
                        onNavigateRoute(card.seoSlug);
                      }
                    }}
                    className={`inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.1em] px-2.5 py-1 rounded-full transition-colors ${
                      card.footerFg === '#000000'
                        ? 'bg-black/10 hover:bg-black hover:text-white text-black'
                        : 'bg-white/15 hover:bg-white hover:text-black text-white'
                    }`}
                  >
                    <span>Страница сферы</span>
                    <ArrowRightUpIcon size={11} aria-hidden="true" />
                  </a>

                  {isSelected && (
                    <span
                      className={`font-mono text-[10px] uppercase tracking-[0.12em] px-2.5 py-1 rounded-full ${
                        card.footerFg === '#000000'
                          ? 'bg-black text-white'
                          : 'bg-white text-black font-semibold'
                      }`}
                    >
                      ВЫБРАНО
                    </span>
                  )}
                </div>

                <div className="relative z-10 flex items-center justify-center my-auto">
                  {card.tileType === 'graph-paper' ? (
                    <div
                      className={`voxi-graph-paper relative w-[236px] h-[236px] sm:w-[258px] sm:h-[258px] rounded-[22px] p-5 flex flex-col justify-between text-black shadow-[0_22px_40px_-14px_rgba(0,0,0,0.34)] transition-transform duration-300 ${card.tiltClass} group-hover:rotate-0`}
                    >
                      <span
                        aria-hidden="true"
                        className="absolute -top-2.5 left-1/2 -translate-x-1/2 w-16 h-5 bg-[#EBD48B]/90 -rotate-3 rounded-[2px]"
                      />
                      <div className="flex items-center justify-between pt-1">
                        <span className="font-mono text-[9.5px] uppercase tracking-wider text-[#666666]">
                          {card.tileLabel}
                        </span>
                        <span className="w-5 h-5 rounded-full bg-[#B4F03C]" aria-hidden="true" />
                      </div>
                      <div className="border border-black/30 bg-white/90 p-3 text-left">
                        <div className="font-display text-[17px] font-bold leading-[1.1] tracking-[-0.02em] text-black">
                          {card.tileHeadline}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => handlePlay(card, e)}
                        className="self-start inline-flex items-center gap-1.5 min-h-[44px] min-w-[44px] -ml-2 px-2 text-[12px] font-semibold text-black hover:text-[#0225AC] cursor-pointer"
                      >
                        {isPlaying ? <PauseIcon size={14} /> : <PlayIcon size={14} />}
                        <span>{isPlaying ? 'Пауза' : 'Пример голоса'}</span>
                      </button>
                    </div>
                  ) : (
                    <div
                      className={`w-[236px] h-[236px] sm:w-[258px] sm:h-[258px] rounded-[22px] p-5 flex flex-col justify-between shadow-[0_22px_40px_-14px_rgba(0,0,0,0.35)] transition-transform duration-300 ${card.tiltClass} group-hover:rotate-0 ${
                        card.tileType === 'clean-white'
                          ? 'bg-white text-black'
                          : card.tileType === 'forest'
                          ? 'bg-[#102521] text-white border border-white/10'
                          : 'bg-[#0E0E0E] text-white border border-white/10'
                      }`}
                    >
                      <div className="font-mono text-[9.5px] uppercase tracking-[0.1em] opacity-65">
                        {card.tileLabel}
                      </div>

                      <div className="space-y-2">
                        <div className="font-display text-[19px] sm:text-[21px] font-bold leading-[1.1] tracking-[-0.025em]">
                          {card.tileHeadline}
                        </div>
                        <p className="text-[12px] leading-snug opacity-75">{card.tileNote}</p>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => handlePlay(card, e)}
                        className={`self-start inline-flex items-center gap-1.5 min-h-[44px] min-w-[44px] -ml-2 px-2 text-[12.5px] font-medium cursor-pointer transition-opacity hover:opacity-80 ${
                          isPlaying ? 'text-[#6BFF91]' : ''
                        }`}
                      >
                        {isPlaying ? <PauseIcon size={14} /> : <PlayIcon size={14} />}
                        <span>{isPlaying ? 'Пауза' : 'Пример голоса'}</span>
                      </button>
                    </div>
                  )}
                </div>

                <div
                  style={{ color: card.footerFg }}
                  className="relative z-10 flex items-center justify-between gap-2 font-mono text-[11px] tracking-[0.08em] uppercase"
                >
                  <span>{card.footerLeft}</span>{' '}
                  <span className="opacity-75">{card.footerRight}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Minimal Editorial Scenario Detail Bar beneath Carousel */}
      <div className="w-full max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 mt-6">
        <div className="border-t border-black/[0.1] pt-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#737373]">
              {activeCard.company}
            </div>
            <ul className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[13px] text-[#262626]">
              {activeCard.tasks.map((task) => (
                <li key={task} className="flex items-start gap-2">
                  <CheckCircleIcon size={16} className="text-black shrink-0 mt-0.5" />
                  <span className="leading-snug">{task}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onTestNiche(activeCard.demoNiche)}
              className="inline-flex items-center gap-2 h-[44px] px-5 rounded-full bg-black hover:bg-[#FE432A] text-white text-[13px] font-medium transition-colors cursor-pointer"
            >
              <span>Послушать демо</span>
              <ArrowRightUpIcon size={16} />
            </button>
            <a
              href={activeCard.seoSlug}
              onClick={(e) => {
                if (onNavigateRoute && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                  e.preventDefault();
                  onNavigateRoute(activeCard.seoSlug);
                }
              }}
              className="inline-flex items-center gap-1.5 h-[44px] px-5 rounded-full border border-black/[0.15] hover:border-black bg-white text-black text-[13px] font-medium transition-colors"
            >
              <span>Подробнее о сфере</span>
              <ArrowRightUpIcon size={15} aria-hidden="true" />
            </a>
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex items-center h-[44px] px-5 rounded-full bg-[#F5F5F5] hover:bg-[#D8E738] text-black text-[13px] font-medium transition-colors cursor-pointer"
            >
              Оставить заявку
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
