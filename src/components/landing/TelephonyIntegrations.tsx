import React from 'react';
import { ArrowRightUpIcon } from '@solar-icons/react/bold-duotone';
import { ScrollReveal } from './ScrollReveal';

/**
 * 1-to-1 shopify.design Staggered Editorial Typography Section ("Remote by design. Together in...")
 * transformed 100% into Voxi.by's Belarus Telephony, CRM & Human Handoff architecture.
 */
export const TelephonyIntegrations: React.FC = () => {
  return (
    <section
      id="integrations"
      className="bg-[#F5F5F7] border-y border-black/[0.06] py-16 lg:py-24 scroll-mt-10 overflow-x-clip"
    >
      <div className="w-full max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12">
        {/* Top Monumental Vermilion Red Heading (mirrors "Remote by design.") */}
        <ScrollReveal>
          <div className="mb-4 sm:mb-6 lg:pl-[18%] space-y-3">
            <h2 className="font-display font-bold text-[#FE432A] text-[46px] sm:text-[84px] lg:text-[118px] leading-[0.94] tracking-[-0.048em]">
              Связь 24/7
              <br />
              по всей Беларуси.
            </h2>
            <p className="max-w-xl text-[14.5px] sm:text-[16px] text-[#525252] leading-relaxed">
              Инженеры Voxi.by бесплатно подключают вашу корпоративную облачную АТС (А1, МТС, Белтелеком IMS, Unitalk, Битрикс24) во всех областях РБ — официально по SIP-транку бизнеса без смены рекламного номера.
            </p>
          </div>
        </ScrollReveal>

        {/* Staggered Giant Black Display Rows with Tucked Micro-Mono Metadata */}
        <div className="space-y-2 sm:space-y-1 font-display font-bold text-black text-[42px] sm:text-[78px] lg:text-[112px] leading-[0.95] tracking-[-0.048em]">
          {/* Row 1 */}
          <ScrollReveal>
            <div className="flex flex-wrap items-baseline gap-x-4 lg:pl-[4%]">
              <span>Подключаем</span>
            </div>
          </ScrollReveal>

          {/* Row 2: A1 & MTS + right annotation */}
          <ScrollReveal delayMs={40}>
            <div className="flex flex-wrap items-end gap-x-4 gap-y-2 lg:pl-[24%]">
              <span>А1 и МТС</span>{' '}
              <span className="font-sans text-[12px] sm:text-[13px] font-medium tracking-normal leading-[1.35] text-[#6e6e73] pb-2 sm:pb-3">
                Ваш действующий номер
                <br />
                запуск за 1–2 рабочих дня
              </span>
            </div>
          </ScrollReveal>

          {/* Row 3: left annotation + Unitalk */}
          <ScrollReveal delayMs={80}>
            <div className="flex flex-wrap items-end gap-x-4 gap-y-2 lg:pl-[34%]">
              <span className="font-sans text-[12px] sm:text-[13px] font-medium tracking-normal leading-[1.35] text-[#6e6e73] pb-2 sm:pb-3 order-2 sm:order-1">
                Виртуальная АТС клиента (SIP),
                <br />
                Белтелеком IMS · Битрикс24
              </span>{' '}
              <span className="order-1 sm:order-2">Unitalk</span>
            </div>
          </ScrollReveal>

          {/* Row 4: Inline rounded card between words */}
          <ScrollReveal delayMs={120}>
            <div className="flex flex-wrap items-center gap-x-4 sm:gap-x-6 gap-y-3 lg:pl-[14%] py-1">
              <span>Ваша</span>
              <a
                href="#faq"
                className="group inline-flex flex-col justify-between w-[196px] sm:w-[244px] h-[98px] sm:h-[118px] rounded-[18px] bg-[#141416] text-white p-3.5 sm:p-4 align-middle hover:bg-black transition-colors tracking-normal leading-normal"
              >
                <div className="flex items-center justify-between">
                  <span className="font-sans text-[11.5px] font-medium text-white/65 leading-none">
                    Перевод на сотрудника
                  </span>
                  <ArrowRightUpIcon size={15} className="text-white/75 group-hover:text-white shrink-0" />
                </div>
                <div className="font-sans text-[13px] sm:text-[13.5px] font-medium tracking-normal leading-[1.3] text-white">
                  Сложный вопрос →
                  <br />
                  соединяем с менеджером
                </div>
              </a>
              <span>CRM</span>
              <span className="font-sans text-[12px] sm:text-[13px] font-medium tracking-normal leading-[1.35] text-[#6e6e73] self-end pb-2 sm:pb-3">
                YCLIENTS, Google Календарь,
                <br />
                Bitrix24, amoCRM
              </span>
            </div>
          </ScrollReveal>

          {/* Row 5: left caption + Telegram */}
          <ScrollReveal delayMs={160}>
            <div className="flex flex-wrap items-end gap-x-4 gap-y-2 lg:pl-[36%]">
              <span className="font-sans text-[12px] sm:text-[13px] font-medium tracking-normal leading-[1.35] text-[#6e6e73] pb-2 sm:pb-3 order-2 sm:order-1">
                Карточка клиента за секунду
                <br />
                в личный чат или группу
              </span>
              <span className="order-1 sm:order-2">Telegram</span>
            </div>
          </ScrollReveal>

          {/* Row 6: Таблицы + right caption */}
          <ScrollReveal delayMs={200}>
            <div className="flex flex-wrap items-end gap-x-4 gap-y-2 lg:pl-[20%]">
              <span>Таблицы</span>
              <span className="font-sans text-[12px] sm:text-[13px] font-medium tracking-normal leading-[1.35] text-[#6e6e73] pb-2 sm:pb-3">
                Google Sheets · Make / Webhook
                <br />
                хранение заявок в РБ (90 дней)
              </span>
            </div>
          </ScrollReveal>
        </div>
      </div>
    </section>
  );
};
