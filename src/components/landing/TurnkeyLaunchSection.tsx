import React from 'react';
import {
  ArrowRightUpIcon,
  CheckCircleIcon,
  DocumentTextIcon,
  PauseIcon,
  SendSquareIcon,
} from '@solar-icons/react/bold-duotone';
import { ScrollReveal } from './ScrollReveal';

interface TurnkeyLaunchSectionProps {
  onOpenAuth: () => void;
}

const LAUNCH_STEPS = [
  {
    num: '01',
    title: 'Короткая заявка и ваш прайс',
    desc: 'Скидываете ссылку на сайт, Instagram или прайс-лист в Telegram — без заполнения длинных анкет и ТЗ.',
    time: '5 минут',
  },
  {
    num: '02',
    title: 'Сборка сценария и тест голоса',
    desc: 'Инженер настраивает ответы в BYN, график работы, правила перевода на менеджера и даёт вам прослушать бота.',
    time: 'День 1',
  },
  {
    num: '03',
    title: 'Подключение облачной АТС и CRM',
    desc: 'Привязываем внутреннюю SIP-линию вашей АТС (А1, МТС, Белтелеком, Unitalk), Telegram и YCLIENTS / Google Календарь.',
    time: 'День 1–2',
  },
  {
    num: '04',
    title: 'Приём звонков 24/7 под контролем',
    desc: 'Линия начинает спасать пропущенные и вечерние вызовы; правки прайса и акций инженер вносит бесплатно за 10 минут.',
    time: 'Постоянно',
  },
];

export const TurnkeyLaunchSection: React.FC<TurnkeyLaunchSectionProps> = ({ onOpenAuth }) => {
  return (
    <section className="relative bg-white py-20 lg:py-28">
      <div className="w-full max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 space-y-12">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <h2 className="font-display font-bold text-[#1d1d1f] text-[36px] sm:text-[52px] lg:text-[64px] leading-[1.0] tracking-[-0.04em]">
              Запуск под ключ за 1–2 дня
            </h2>
            <p className="text-[15px] sm:text-[17px] leading-relaxed text-[#525252]">
              Вам не нужно изучать конструкторы, писать промпты или настраивать телефонию вручную — всё делает персональный инженер за 0 BYN.
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenAuth}
            className="self-start lg:self-auto inline-flex items-center gap-2 h-12 px-6 rounded-full bg-black hover:bg-[#171717] text-white text-[14px] font-semibold transition-colors cursor-pointer shrink-0"
          >
            <span>Запустить под ключ</span>
            <ArrowRightUpIcon size={16} className="text-[#6BFF91]" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left 7 cols: 4 Turnkey Onboarding Steps */}
          <ScrollReveal className="lg:col-span-7 h-full">
            <div className="h-full rounded-[28px] bg-[#F5F5F7] border border-black/[0.06] p-6 sm:p-8 flex flex-col justify-between gap-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {LAUNCH_STEPS.map((step) => (
                  <div
                    key={step.num}
                    className="rounded-[20px] bg-white border border-black/[0.06] p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-bold text-black bg-[#F5F5F7] px-2.5 py-1 rounded-full">
                        {step.num}
                      </span>
                      <span className="font-mono text-[11px] text-[#737373]">{step.time}</span>
                    </div>
                    <div className="space-y-1.5">
                      <h3 className="font-display text-[17px] font-bold tracking-[-0.02em] text-black leading-snug">
                        {step.title}
                      </h3>
                      <p className="text-[13px] text-[#525252] leading-relaxed">{step.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </ScrollReveal>

          {/* Right 5 cols: What the Business Owner Actually Sees */}
          <ScrollReveal delayMs={70} className="lg:col-span-5 h-full">
            <div className="h-full rounded-[28px] bg-[#141416] text-white p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10.5px] uppercase tracking-[0.1em] text-[#6BFF91]">
                    ЧТО ВИДИТ РУКОВОДИТЕЛЬ
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.08] text-[11px] text-white/80 font-mono">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#6BFF91]" />
                    24/7 онлайн
                  </span>
                </div>

                {/* Realistic Telegram Lead Card Preview */}
                <div className="rounded-[20px] bg-white/[0.06] border border-white/[0.1] p-4 space-y-2.5 text-[12.5px]">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-white/55">
                    <span className="inline-flex items-center gap-1.5 text-white font-semibold">
                      <SendSquareIcon size={14} className="text-[#6BFF91]" />
                      <span>Карточка в Telegram</span>
                    </span>
                    <span className="font-mono">через 1 сек</span>
                  </div>
                  <div className="space-y-1 text-white/85 leading-snug">
                    <div>
                      <strong className="text-white">Дмитрий</strong> ·{' '}
                      <span className="font-mono text-white/75">+375 (29) 642-XX-XX</span>
                    </div>
                    <div className="text-white/70">
                      Диагностика подвески VW Tiguan · Сегодня 18:30 · 35 BYN
                    </div>
                  </div>
                </div>

                {/* Real Owner Dashboard Capabilities */}
                <div className="space-y-2.5 text-[13px] text-white/80 pt-1">
                  <div className="flex items-start gap-2.5">
                    <PauseIcon size={16} className="text-[#D8E738] shrink-0 mt-0.5" />
                    <span>Пауза и запуск линии в 1 клик в личном кабинете</span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <CheckCircleIcon size={16} className="text-[#6BFF91] shrink-0 mt-0.5" />
                    <span>Журнал всех звонков, расшифровки, статусы лидов и выгрузка в Excel (CSV)</span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <DocumentTextIcon size={16} className="text-white/80 shrink-0 mt-0.5" />
                    <span>Счёт по безналу (р/с), оплата через bePaid/ЕРИП и односторонний Акт № 13</span>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-white/[0.1] flex items-center justify-between gap-3 text-[12px] text-white/60">
                <span>Настройка и поддержка инженера</span>
                <span className="font-mono font-bold text-[#6BFF91]">0 BYN</span>
              </div>
            </div>
          </ScrollReveal>
        </div>
      </div>
    </section>
  );
};
