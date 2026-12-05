import React, { useState, useEffect, useRef } from 'react';
import {
  ArrowRightUpIcon,
  PlayIcon,
  PauseIcon,
  PhoneCallingRoundedIcon,
} from '@solar-icons/react/bold-duotone';
import { VoiceSimulator } from '../../lib/speechSynth';
import { VoiceId } from '../../types';
import { ScrollReveal } from './ScrollReveal';

interface HeroProps {
  onOpenVoiceTest?: () => void;
  onOpenAuth: () => void;
}

interface DialogueLine {
  speaker: 'caller' | 'bot';
  time: string;
  text: string;
  spokenText: string;
  voice: VoiceId;
}

interface BentoDemo {
  id: 'sto' | 'driving' | 'clinic';
  label: string;
  company: string;
  voice: VoiceId;
  durationLabel: string;
  dialogue: DialogueLine[];
  client: string;
  phone: string;
  slot: string;
  priceByn: string;
}

const BENTO_DEMOS: BentoDemo[] = [
  {
    id: 'sto',
    label: 'СТО',
    company: 'Пример: Автосервис (г. Минск)',
    voice: 'maxim',
    durationLabel: '0:28',
    dialogue: [
      {
        speaker: 'bot',
        time: '00:01',
        text: 'Здравствуйте! Чем я могу помочь вашему автомобилю?',
        spokenText: 'Здравствуйте! Чем я могу помочь вашему автомобилю?',
        voice: 'maxim',
      },
      {
        speaker: 'caller',
        time: '00:05',
        text: 'Добрый вечер! Стучит подвеска на кочках, можно завтра или сегодня вечером на диагностику?',
        spokenText: 'Добрый вечер! Стучит подвеска на кочках, можно сегодня вечером на диагностику?',
        voice: 'anna',
      },
      {
        speaker: 'bot',
        time: '00:12',
        text: 'Комплексная диагностика стоит 35 BYN, при ремонте у нас — бесплатно. Сегодня на 18:30 свободен бокс №2. Назовите марку авто?',
        spokenText:
          'Да, сегодня на восемнадцать тридцать свободен второй бокс. Назовите марку автомобиля, и я забронирую время за вами.',
        voice: 'maxim',
      },
      {
        speaker: 'bot',
        time: '00:22',
        text: 'Готово! Отправил вам SMS-визитку с адресом, картой проезда и ценами в BYN.',
        spokenText:
          'Готово! Отправил вам SMS-визитку с адресом, картой проезда и ценами в белорусских рублях.',
        voice: 'maxim',
      },
    ],
    client: 'Дмитрий · VW Tiguan',
    phone: '+375 (29) 642-XX-XX',
    slot: 'Сегодня, 18:30 · Бокс №2',
    priceByn: 'от 35 BYN',
  },
  {
    id: 'driving',
    label: 'Автошкола',
    company: 'Пример: Автошкола (г. Минск)',
    voice: 'anna',
    durationLabel: '0:31',
    dialogue: [
      {
        speaker: 'bot',
        time: '00:01',
        text: 'Здравствуйте! Голосовой ассистент Анна, разговор записывается. Чем могу вам помочь?',
        spokenText: 'Здравствуйте! Вас приветствует компания. Меня зовут Анна, чем могу вам помочь?',
        voice: 'anna',
      },
      {
        speaker: 'caller',
        time: '00:06',
        text: 'Подскажите, сколько стоит категория B и есть ли рассрочка?',
        spokenText: 'Подскажите, сколько стоит категория Б и есть ли рассрочка?',
        voice: 'maxim',
      },
      {
        speaker: 'bot',
        time: '00:11',
        text: 'Полный курс стоит 1 050 BYN, рассрочка на 4 платежа без справок. Сегодня в 18:30 есть место на вводное занятие.',
        spokenText:
          'Полный курс обучения стоит тысячу пятьдесят белорусских рублей. Мы оформляем беспроцентную рассрочку на четыре платежа без справок о доходах.',
        voice: 'anna',
      },
      {
        speaker: 'bot',
        time: '00:23',
        text: 'Записала вас! Отправила в SMS памятку по медкомиссии и адрес учебного класса.',
        spokenText:
          'С удовольствием! Подскажите ваше имя, и я отправлю вам в SMS памятку по медкомиссии и расписание организационного собрания.',
        voice: 'anna',
      },
    ],
    client: 'Екатерина · Категория B',
    phone: '+375 (33) 319-XX-XX',
    slot: 'Завтра, 18:30 · Вечерняя группа',
    priceByn: '1 050 BYN',
  },
  {
    id: 'clinic',
    label: 'Клиника',
    company: 'Пример: Стоматология (г. Минск)',
    voice: 'anna',
    durationLabel: '0:29',
    dialogue: [
      {
        speaker: 'bot',
        time: '00:01',
        text: 'Здравствуйте! Голосовой ассистент Анна, разговор записывается. Записать вас к врачу?',
        spokenText: 'Здравствуйте! Вас приветствует компания. Меня зовут Анна, чем могу вам помочь?',
        voice: 'anna',
      },
      {
        speaker: 'caller',
        time: '00:06',
        text: 'Болит зуб со вчерашнего дня, можно попасть на приём сегодня и какая цена осмотра?',
        spokenText: 'Болит зуб со вчерашнего дня, можно попасть на приём сегодня?',
        voice: 'maxim',
      },
      {
        speaker: 'bot',
        time: '00:12',
        text: 'При острой боли принимаем без очереди! Сегодня в 17:45 есть окно у хирурга-терапевта, консультация — 45 BYN.',
        spokenText:
          'При острой боли мы принимаем без очереди! Сегодня в семнадцать сорок пять есть окно у хирурга-терапевта. Записать вас на это время?',
        voice: 'anna',
      },
      {
        speaker: 'bot',
        time: '00:22',
        text: 'Запись подтверждена! В течение 10 секунд придёт SMS с адресом клиники и временем приёма.',
        spokenText:
          'Уже отправляю! В течение десяти секунд вам придет сообщение с точным адресом, точкой на карте и актуальным прайс-листом в белорусских рублях.',
        voice: 'anna',
      },
    ],
    client: 'Алексей · Консультация',
    phone: '+375 (44) 705-XX-XX',
    slot: 'Сегодня, 17:45 · Кабинет №1',
    priceByn: '45 BYN',
  },
];

export const Hero: React.FC<HeroProps> = ({ onOpenVoiceTest, onOpenAuth }) => {
  return (
    <section id="showcase" className="relative bg-white pb-12 lg:pb-16">
      <div className="w-full max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12">
        {/* Centered Hero Lockup with Focused Primary Action */}
        <div className="pt-6 sm:pt-10 lg:pt-12 pb-6 sm:pb-8 text-center flex flex-col items-center justify-center">
          <h1 className="font-display font-bold text-black text-[44px] sm:text-[82px] lg:text-[112px] xl:text-[128px] leading-[0.94] tracking-[-0.048em] select-none">
            Каждый звонок
            <br />
            в запись 24/7
          </h1>

          <p className="mt-4 sm:mt-6 max-w-[600px] text-[15px] sm:text-[17px] leading-[1.48] font-medium text-[#262626]">
            Голосовой ИИ-администратор отвечает за ~1 сек, называет цены в BYN и записывает клиентов в CRM и Telegram. Подключаем ваш номер А1, МТС или Белтелеком.
          </p>

          {/* Clear Primary (Demo) & Secondary (Lead Form) Hierarchy */}
          <div className="mt-6 sm:mt-7 flex flex-wrap items-center justify-center gap-3 w-full">
            <button
              type="button"
              onClick={() => onOpenVoiceTest?.()}
              className="inline-flex items-center justify-center gap-2.5 min-h-[46px] sm:min-h-[48px] px-6 sm:px-7 rounded-full bg-black hover:bg-[#FE432A] text-white text-[13.5px] sm:text-[14px] font-semibold transition-colors cursor-pointer"
            >
              <PhoneCallingRoundedIcon size={17} className="text-[#6BFF91]" />
              <span>Послушать демо</span>
            </button>
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex items-center justify-center gap-2 min-h-[46px] sm:min-h-[48px] px-6 sm:px-7 rounded-full bg-[#F5F5F5] hover:bg-[#D8E738] border border-black/[0.14] text-black text-[13.5px] sm:text-[14px] font-semibold transition-colors cursor-pointer"
            >
              <span>Оставить заявку</span>
              <ArrowRightUpIcon size={16} aria-hidden="true" />
            </button>
          </div>
          <p className="mt-3 text-[13px] text-[#6e6e73]">
            Запуск за 1–2 дня · 0 BYN/мес · 0,65 BYN/мин по факту · отмена без штрафов
          </p>
        </div>
      </div>
    </section>
  );
};

export const HeroShowcaseCards: React.FC = () => {
  const [activeId, setActiveId] = useState<'sto' | 'driving' | 'clinic'>('sto');
  const [isPlayingDialogue, setIsPlayingDialogue] = useState(false);
  const [activeTurnIdx, setActiveTurnIdx] = useState<number | null>(null);
  const playbackRunIdRef = useRef(0);

  const activeDemo = BENTO_DEMOS.find((d) => d.id === activeId) || BENTO_DEMOS[0];

  useEffect(() => {
    return () => {
      playbackRunIdRef.current += 1;
      VoiceSimulator.stop();
    };
  }, []);

  const stopDialoguePlayback = () => {
    playbackRunIdRef.current += 1;
    VoiceSimulator.stop();
    setIsPlayingDialogue(false);
    setActiveTurnIdx(null);
  };

  const handlePlayFullDialogue = async () => {
    if (isPlayingDialogue) {
      stopDialoguePlayback();
      return;
    }

    VoiceSimulator.unlock();
    VoiceSimulator.stop();
    const runId = ++playbackRunIdRef.current;
    setIsPlayingDialogue(true);

    for (let i = 0; i < activeDemo.dialogue.length; i++) {
      if (runId !== playbackRunIdRef.current) return;
      const line = activeDemo.dialogue[i];
      setActiveTurnIdx(i);
      await VoiceSimulator.speak(line.spokenText, line.voice);
      if (runId !== playbackRunIdRef.current) return;
      await new Promise((r) => setTimeout(r, 260));
    }

    if (runId === playbackRunIdRef.current) {
      setIsPlayingDialogue(false);
      setActiveTurnIdx(null);
    }
  };

  return (
    <section className="relative bg-white py-16 lg:py-24">
      <div className="w-full max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12">
        {/* Clean 3-Card Showcase Row */}
        <div className="relative">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
            {/* Card 1: Multi-Turn Phone Dialogue Player */}
            <div className="rounded-[24px] bg-[#141416] p-6 sm:p-7 text-white flex flex-col justify-between gap-5">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12.5px] font-medium text-white/60">
                    Живой диалог
                  </span>
                  <div
                    role="tablist"
                    aria-label="Примеры телефонных диалогов по сферам"
                    className="inline-flex items-center gap-1 p-1 rounded-full bg-white/10"
                  >
                    {BENTO_DEMOS.map((demo) => {
                      const selected = demo.id === activeId;
                      return (
                        <button
                          key={demo.id}
                          type="button"
                          role="tab"
                          aria-selected={selected}
                          onClick={() => {
                            stopDialoguePlayback();
                            setActiveId(demo.id);
                          }}
                          className={`min-h-[34px] sm:min-h-[28px] px-3 sm:px-2.5 py-1 rounded-full text-[11.5px] font-medium transition-colors cursor-pointer ${
                            selected ? 'bg-white text-black' : 'text-white/70 hover:text-white'
                          }`}
                        >
                          {demo.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="font-display text-[46px] sm:text-[52px] font-bold leading-[0.96] tracking-[-0.04em] text-white">
                    ~1 сек
                  </div>
                  <div className="mt-1.5 text-[13px] text-white/65">
                    Естественный отклик в разговоре ({activeDemo.durationLabel})
                  </div>
                </div>

                <div className="space-y-2">
                  {activeDemo.dialogue.slice(0, 3).map((line, idx) => {
                    const isCurrent = activeTurnIdx === idx;
                    const isCaller = line.speaker === 'caller';
                    return (
                      <div
                        key={`${activeDemo.id}-${idx}`}
                        className={`rounded-[14px] p-3 text-[12.5px] leading-snug transition-colors ${
                          isCurrent
                            ? 'bg-emerald-400 text-black font-medium ring-2 ring-white'
                            : isCaller
                            ? 'bg-white/[0.07] text-white/85'
                            : 'bg-white text-black font-medium'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] opacity-65 mb-0.5">
                          <span>{isCaller ? 'Клиент' : 'Администратор'}</span>
                          <span className="tabular-nums">{line.time}</span>
                        </div>
                        <div>«{line.text}»</div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void handlePlayFullDialogue()}
                  className={`inline-flex items-center gap-2 h-10 px-4 rounded-full text-[12.5px] font-medium transition-colors cursor-pointer ${
                    isPlayingDialogue
                      ? 'bg-white text-black'
                      : 'bg-white/15 hover:bg-white text-white hover:text-black'
                  }`}
                >
                  {isPlayingDialogue ? <PauseIcon size={14} /> : <PlayIcon size={14} />}
                  <span>
                    {isPlayingDialogue
                      ? 'Остановить'
                      : `Прослушать (${activeDemo.durationLabel})`}
                  </span>
                </button>
                <span className="text-[12px] text-white/45">
                  Пример звонка
                </span>
              </div>
            </div>

            {/* Card 2: Bookings in CRM + Telegram Lead Preview */}
            <ScrollReveal className="h-full">
              <div className="h-full rounded-[24px] bg-[#F5F5F7] border border-black/[0.06] p-6 sm:p-7 flex flex-col justify-between gap-5">
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2 text-[12.5px] text-[#6e6e73]">
                    <span className="font-medium text-[#1d1d1f]">Записи в CRM и Telegram</span>
                    <span>Пример карточек</span>
                  </div>

                  <div className="space-y-2.5">
                    {BENTO_DEMOS.map((item) => {
                      const isSelected = item.id === activeId;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            stopDialoguePlayback();
                            setActiveId(item.id);
                          }}
                          className={`w-full text-left rounded-[16px] p-3.5 transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-white shadow-[0_10px_24px_-10px_rgba(0,0,0,0.12)] ring-1 ring-black/[0.06]'
                              : 'bg-white/65 hover:bg-white'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <span className="font-display text-[14.5px] font-bold text-[#1d1d1f] min-w-0">
                              {item.client}
                            </span>
                            <span className="text-[11.5px] font-semibold text-[#1d1d1f] bg-black/[0.05] px-2.5 py-0.5 rounded-full whitespace-nowrap shrink-0 tabular-nums">
                              {item.priceByn}
                            </span>
                          </div>
                          <div className="mt-1 text-[12px] text-[#6e6e73] flex items-center justify-between gap-2">
                            <span>{item.slot}</span>
                            <span className="text-[11.5px] font-medium text-emerald-700 whitespace-nowrap shrink-0">
                              CRM + Telegram
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Clean Telegram notification preview (no emoji, no ALL-CAPS) */}
                <div className="rounded-[16px] bg-white border border-black/[0.07] p-4 space-y-1 text-[12.5px] shadow-[0_2px_10px_-4px_rgba(15,23,42,0.06)]">
                  <div className="flex items-center justify-between gap-2 text-[11.5px] text-[#6e6e73]">
                    <span className="font-semibold text-[#1d1d1f]">Уведомление в Telegram</span>
                    <span>+ SMS клиенту</span>
                  </div>
                  <div className="text-[#1d1d1f] font-medium truncate">
                    {activeDemo.client} · {activeDemo.slot}
                  </div>
                  <div className="text-[12px] text-[#6e6e73] tabular-nums">
                    {activeDemo.phone} · {activeDemo.priceByn}
                  </div>
                </div>
              </div>
            </ScrollReveal>

            {/* Card 3: Belarus Telephony & Turnkey Launch (clean solid surface, no SVG web) */}
            <ScrollReveal delayMs={60} className="h-full">
              <div className="h-full rounded-[24px] bg-[#0225AC] text-white p-6 sm:p-7 flex flex-col justify-between gap-6">
                <div className="flex items-center justify-between gap-2 text-[12.5px] text-white/75">
                  <span>Вся Беларусь</span>
                  <span>Без смены номера</span>
                </div>

                <div className="space-y-3">
                  <div className="font-display text-[32px] sm:text-[36px] font-bold tracking-[-0.035em] leading-[1.04]">
                    А1 · МТС · Белтелеком
                  </div>
                  <p className="text-[14px] text-white/85 leading-relaxed">
                    Подключаем как внутренний SIP-номер вашей облачной АТС (А1, МТС, Белтелеком IMS, Unitalk, Битрикс24), принимаем до 10 звонков параллельно и переводим сложные вопросы на менеджера.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-4 pt-4 border-t border-white/15">
                  <div>
                    <div className="font-display text-[26px] font-bold leading-none text-white">
                      1–2 дня
                    </div>
                    <div className="mt-1.5 text-[12px] text-white/75">
                      Запуск под ключ
                    </div>
                  </div>
                  <div>
                    <div className="font-display text-[26px] font-bold leading-none text-white">
                      0 BYN
                    </div>
                    <div className="mt-1.5 text-[12px] text-white/75">
                      Настройка и абонплата
                    </div>
                  </div>
                </div>
              </div>
            </ScrollReveal>
          </div>
        </div>
      </div>
    </section>
  );
};
