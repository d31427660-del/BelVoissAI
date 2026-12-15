import React from 'react';
import {
  PhoneCallingRoundedIcon,
  ChatRoundDotsIcon,
  CheckCircleIcon,
  ArrowRightIcon,
} from '@solar-icons/react/bold-duotone';
import { ScrollReveal } from './ScrollReveal';

interface CallJourneyScrollProps {
  onOpenAuth: () => void;
}

const CALL_STEPS = [
  {
    num: '1',
    icon: PhoneCallingRoundedIcon,
    title: 'Клиент звонит в компанию',
    desc: 'Когда сотрудники заняты, на обеде или рабочий день уже закончен, голосовой администратор снимает трубку по линии вашей облачной АТС (до 10 звонков одновременно).',
    meta: 'Ответ с 1-го гудка или через 10–12 сек неответа',
  },
  {
    num: '2',
    icon: ChatRoundDotsIcon,
    title: 'Отвечает по вашему прайсу',
    desc: 'Ведёт естественный диалог без кнопочного меню «нажмите 1»: называет точные цены в BYN, уточняет детали заказа и подбирает свободное окно в расписании.',
    meta: 'Отклик в разговоре ~1 сек · перевод на менеджера по просьбе',
  },
  {
    num: '3',
    icon: CheckCircleIcon,
    title: 'Записывает в CRM и Telegram',
    desc: 'Фиксирует имя, телефон, услугу и время сразу в YCLIENTS, Bitrix24 или Google Календаре, отправляет карточку руководителю в Telegram и сохраняет в личном кабинете.',
    meta: 'Готовая заявка за секунду после звонка',
  },
];

export const CallJourneyScroll: React.FC<CallJourneyScrollProps> = ({ onOpenAuth }) => {
  return (
    <section id="how-it-works" className="relative bg-white py-20 lg:py-28 scroll-mt-24">
      <div className="w-full max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 space-y-12">
        {/* Clean Apple-style Section Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <h2 className="font-display font-bold text-[#1d1d1f] text-[36px] sm:text-[52px] lg:text-[64px] leading-[1.02] tracking-[-0.04em]">
              Как проходит звонок
            </h2>
            <p className="text-[15px] sm:text-[17px] leading-relaxed text-[#6e6e73]">
              Весь путь от первого гудка до готовой записи в вашем журнале занимает меньше минуты — без ожидания на линии и потерянных обращений.
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenAuth}
            className="self-start lg:self-auto inline-flex items-center gap-2.5 h-12 px-6 rounded-full bg-[#1d1d1f] hover:bg-black text-white text-[14px] font-semibold transition-colors cursor-pointer shrink-0"
          >
            <span>Оставить заявку</span>
            <ArrowRightIcon size={16} aria-hidden="true" />
          </button>
        </div>

        {/* 3 Clean Equal Cards in One Row */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
          {CALL_STEPS.map((step, idx) => {
            const Icon = step.icon;
            return (
              <ScrollReveal key={step.num} delayMs={idx * 50} className="h-full">
                <div className="h-full rounded-[24px] bg-[#F5F5F7] border border-black/[0.06] p-7 sm:p-8 flex flex-col justify-between gap-8">
                  <div className="space-y-5">
                    <div className="flex items-center justify-between gap-3">
                      <span className="w-11 h-11 rounded-[14px] bg-white border border-black/[0.07] shadow-[0_2px_8px_-2px_rgba(15,23,42,0.06)] text-[#1d1d1f] flex items-center justify-center">
                        <Icon size={20} aria-hidden="true" />
                      </span>
                      <span className="text-[13px] font-semibold text-[#86868b]">
                        Шаг {step.num}
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      <h3 className="font-display text-[22px] sm:text-[24px] font-bold leading-[1.15] tracking-[-0.025em] text-[#1d1d1f]">
                        {step.title}
                      </h3>
                      <p className="text-[14.5px] leading-relaxed text-[#525252]">
                        {step.desc}
                      </p>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-black/[0.07] text-[12.5px] font-medium text-[#6e6e73]">
                    {step.meta}
                  </div>
                </div>
              </ScrollReveal>
            );
          })}
        </div>
      </div>
    </section>
  );
};
