import React, { useState, useRef } from 'react';
import {
  CheckCircleIcon,
  ArrowRightUpIcon,
  ShieldCheckIcon,
  AltArrowDownIcon,
} from '@solar-icons/react/bold-duotone';
import { ScrollReveal } from './ScrollReveal';
import { trackGoal } from '../../lib/analytics';

interface ValueAndPricingProps {
  onOpenAuth: () => void;
  defaultAverageCheck?: number;
}

export const ValueAndPricing: React.FC<ValueAndPricingProps> = ({
  onOpenAuth,
  defaultAverageCheck = 80,
}) => {
  // Interactive Value Calculator State (BYN) — conservative 25% default conversion
  const [callsPerDay, setCallsPerDay] = useState<number>(30);
  const [missedPercent, setMissedPercent] = useState<number>(20);
  const [averageCheck, setAverageCheck] = useState<number>(defaultAverageCheck);
  const [conversionPercent, setConversionPercent] = useState<number>(25);
  const [marginPercent, setMarginPercent] = useState<number>(100); // 100 = оборот (выручка), 40 = маржа 40%
  const [showAdvancedCalc, setShowAdvancedCalc] = useState<boolean>(false);
  const trackedRoiRef = useRef(false);

  const notifyRoiUsed = () => {
    if (!trackedRoiRef.current) {
      trackedRoiRef.current = true;
      trackGoal('roi_calculator_used');
    }
  };

  // Calculator math (unified 0.65 BYN/min postpaid rate, 0 BYN/mo fixed fee)
  const callsPerMonth = callsPerDay * 30;
  const missedCallsPerMonth = Math.round(callsPerMonth * (missedPercent / 100));
  const savedBookings = Math.round(missedCallsPerMonth * (conversionPercent / 100));
  const savedRevenueMonth = savedBookings * averageCheck;
  const grossContributionMonth = Math.round(savedRevenueMonth * (marginPercent / 100));
  const estimatedMinutesMonth = Math.max(1, Math.round(missedCallsPerMonth * 1.5));
  const effectiveRate = 0.65;
  const voxiCostMonth = Math.max(1, Math.round(estimatedMinutesMonth * effectiveRate));
  const netGainMonth = Math.max(0, grossContributionMonth - voxiCostMonth);
  const unitContribution = Math.max(1, averageCheck * (marginPercent / 100));
  const paybackBookings = Math.max(1, Math.ceil(voxiCostMonth / unitContribution));

  const sliderStyle = (min: number, max: number, value: number): React.CSSProperties =>
    ({
      '--attr-min': min,
      '--attr-max': max,
      '--control-value': value,
    }) as React.CSSProperties;

  return (
    <section
      id="calculator"
      className="bg-white py-20 lg:py-28 scroll-mt-24"
    >
      <div className="w-full max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 space-y-20 lg:space-y-28">
        {/* PART 1: Value / ROI Calculator in BYN */}
        <div className="space-y-10">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <h2 className="font-display font-bold text-black text-[40px] sm:text-[62px] lg:text-[80px] leading-[0.95] tracking-[-0.045em] max-w-3xl">
              Сколько денег
              <br />
              остаётся в бизнесе
            </h2>

            <p className="max-w-sm text-[15px] sm:text-[16px] leading-relaxed text-[#525252]">
              Подставьте поток звонков, средний чек и рентабельность вашей услуги — калькулятор честно покажет сохранённый оборот или маржу за вычетом счёта Voxi.by.
            </p>
          </div>

          <ScrollReveal>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              {/* Left 7 Cols: Crisp Controls Card */}
              <div className="lg:col-span-7 rounded-[28px] bg-[#F5F5F5] border border-black/[0.08] p-7 sm:p-9 lg:p-10 flex flex-col justify-between gap-8">
                <div className="space-y-6">
                  {/* Slider 1 */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <label
                        htmlFor="calc-calls-day"
                        className="text-[14px] sm:text-[15px] font-medium text-black"
                      >
                        Входящих звонков в день
                      </label>
                      <span className="font-mono text-[14px] font-semibold text-black bg-white border border-black/[0.08] px-3 py-1 rounded-full tabular-nums whitespace-nowrap shrink-0">
                        {callsPerDay} / день
                      </span>
                    </div>
                    <input
                      id="calc-calls-day"
                      type="range"
                      min={5}
                      max={150}
                      step={5}
                      value={callsPerDay}
                      aria-valuetext={`${callsPerDay} входящих звонков в день`}
                      style={sliderStyle(5, 150, callsPerDay)}
                      onChange={(e) => {
                        setCallsPerDay(Number(e.target.value));
                        notifyRoiUsed();
                      }}
                      className="voxi-editorial-slider"
                    />
                    <div className="flex justify-between font-mono text-[10.5px] text-[#737373]">
                      <span>5</span>
                      <span>50</span>
                      <span>100</span>
                      <span>150</span>
                    </div>
                  </div>

                  {/* Slider 2 */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <label
                        htmlFor="calc-missed-pct"
                        className="text-[14px] sm:text-[15px] font-medium text-black"
                      >
                        Доля неотвеченных вызовов (вечер, пик, выходные)
                      </label>
                      <span className="font-mono text-[14px] font-semibold text-[#C82A14] bg-[#FE432A]/12 px-3 py-1 rounded-full tabular-nums whitespace-nowrap shrink-0">
                        {missedPercent}%
                      </span>
                    </div>
                    <input
                      id="calc-missed-pct"
                      type="range"
                      min={5}
                      max={50}
                      step={5}
                      value={missedPercent}
                      aria-valuetext={`${missedPercent} процентов пропущенных вызовов`}
                      style={sliderStyle(5, 50, missedPercent)}
                      onChange={(e) => {
                        setMissedPercent(Number(e.target.value));
                        notifyRoiUsed();
                      }}
                      className="voxi-editorial-slider voxi-editorial-slider--vermilion"
                    />
                    <div className="flex justify-between font-mono text-[10.5px] text-[#737373]">
                      <span>5%</span>
                      <span>20% (типично с вечером)</span>
                      <span>50%</span>
                    </div>
                  </div>

                  {/* Slider 3 */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <label
                        htmlFor="calc-avg-check"
                        className="text-[14px] sm:text-[15px] font-medium text-black"
                      >
                        Средний чек услуги / заказа (BYN)
                      </label>
                      <span className="font-mono text-[14px] font-semibold text-black bg-white border border-black/[0.08] px-3 py-1 rounded-full tabular-nums whitespace-nowrap shrink-0">
                        {averageCheck} BYN
                      </span>
                    </div>
                    <input
                      id="calc-avg-check"
                      type="range"
                      min={20}
                      max={500}
                      step={10}
                      value={averageCheck}
                      aria-valuetext={`${averageCheck} белорусских рублей`}
                      style={sliderStyle(20, 500, averageCheck)}
                      onChange={(e) => {
                        setAverageCheck(Number(e.target.value));
                        notifyRoiUsed();
                      }}
                      className="voxi-editorial-slider"
                    />
                    <div className="flex justify-between font-mono text-[10.5px] text-[#737373]">
                      <span>20 BYN</span>
                      <span>150 BYN</span>
                      <span>300 BYN</span>
                      <span>500 BYN</span>
                    </div>
                  </div>

                  {/* Collapsible Advanced Conversion & Margin Selectors */}
                  <div className="pt-2 border-t border-black/[0.08]">
                    <button
                      type="button"
                      aria-expanded={showAdvancedCalc}
                      aria-controls="calc-advanced-panel"
                      onClick={() => setShowAdvancedCalc((prev) => !prev)}
                      className="inline-flex items-center gap-2 text-[12.5px] font-semibold text-[#525252] hover:text-black transition-colors cursor-pointer"
                    >
                      <span>
                        Параметры расчёта: конверсия {conversionPercent}% ·{' '}
                        {marginPercent === 100 ? 'оборот' : `маржа ${marginPercent}%`}
                      </span>
                      <AltArrowDownIcon
                        size={15}
                        aria-hidden="true"
                        className={`transition-transform duration-150 ${showAdvancedCalc ? 'rotate-180' : ''}`}
                      />
                    </button>

                    {showAdvancedCalc && (
                      <div id="calc-advanced-panel" className="mt-4 space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div className="space-y-1.5">
                            <span className="block text-[12.5px] font-medium text-black">
                              Конверсия звонка в запись
                            </span>
                            <div
                              role="group"
                              aria-label="Доля конверсии отвеченных звонков в запись"
                              className="inline-flex flex-wrap items-center gap-1 p-1 rounded-full bg-white border border-black/[0.08]"
                            >
                              {[
                                { pct: 20, label: '20%' },
                                { pct: 25, label: '25% база' },
                                { pct: 35, label: '35%' },
                              ].map((opt) => {
                                const active = conversionPercent === opt.pct;
                                return (
                                  <button
                                    key={opt.pct}
                                    type="button"
                                    aria-pressed={active}
                                    onClick={() => setConversionPercent(opt.pct)}
                                    className={`px-2.5 py-1 rounded-full font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                                      active
                                        ? 'bg-black text-white'
                                        : 'text-[#525252] hover:text-black'
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <span className="block text-[12.5px] font-medium text-black">
                              Режим расчёта (оборот / маржа)
                            </span>
                            <div
                              role="group"
                              aria-label="Считать по выручке или по маржинальной прибыли"
                              className="inline-flex flex-wrap items-center gap-1 p-1 rounded-full bg-white border border-black/[0.08]"
                            >
                              {[
                                { pct: 100, label: '100% оборот' },
                                { pct: 50, label: '50% маржа' },
                                { pct: 35, label: '35% маржа' },
                              ].map((opt) => {
                                const active = marginPercent === opt.pct;
                                return (
                                  <button
                                    key={opt.pct}
                                    type="button"
                                    aria-pressed={active}
                                    onClick={() => setMarginPercent(opt.pct)}
                                    className={`px-2.5 py-1 rounded-full font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                                      active
                                        ? 'bg-black text-white'
                                        : 'text-[#525252] hover:text-black'
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>

                        <p className="text-[12px] text-[#525252] leading-relaxed">
                          Средняя длительность диалога — 1,5 мин. Для оценки валовой прибыли за вычетом материалов и зарплаты переключите режим на «50% маржа» или «35% маржа».
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Right 5 Cols: Clean Obsidian Value Summary */}
              <div className="lg:col-span-5 rounded-[28px] bg-[#141416] text-white p-7 sm:p-9 lg:p-10 flex flex-col justify-between gap-7">
                <div className="space-y-6">
                  <div>
                    <span className="text-[13px] font-medium text-white/65">
                      {marginPercent === 100
                        ? 'Сохранённый оборот в месяц'
                        : `Валовая прибыль в месяц (маржа ${marginPercent}%)`}
                    </span>
                    <div className="mt-2 font-display text-[42px] sm:text-[52px] font-extrabold leading-none tracking-[-0.04em] text-white tabular-nums">
                      +{netGainMonth.toLocaleString('ru-RU')} BYN
                    </div>
                    <p className="mt-2 text-[13px] text-white/60">
                      за вычетом расчётного счёта Voxi.by (без НДС; 0 BYN за вызов внутри вашей облачной АТС)
                    </p>
                  </div>

                  <dl className="space-y-3 border-y border-white/[0.1] py-5 text-[13.5px]">
                    <div className="flex items-center justify-between gap-4">
                      <dt className="text-white/65">Обработанных пропущенных звонков</dt>
                      <dd className="font-mono font-semibold text-white tabular-nums">
                        {missedCallsPerMonth} звонков
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <dt className="text-white/65">Расчётных записей (~{conversionPercent}%)</dt>
                      <dd className="font-mono font-semibold text-white tabular-nums">
                        ~{savedBookings} записей
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <dt className="text-white/65">Время диалогов (~1,5 мин/звонок)</dt>
                      <dd className="font-mono text-white/85 tabular-nums">
                        ~{estimatedMinutesMonth} мин · {effectiveRate.toFixed(2)} BYN/мин
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-4 pt-2 border-t border-white/[0.08]">
                      <dt className="text-white/80 font-medium">Расчётный счёт Voxi (без НДС)</dt>
                      <dd className="font-mono font-semibold text-[#D8E738] tabular-nums">
                        ~{voxiCostMonth} BYN / мес
                      </dd>
                    </div>
                  </dl>

                  {voxiCostMonth >= 100 && (
                    <div className="rounded-[14px] bg-white/[0.06] border border-white/10 p-3 text-[12px] text-white/75 leading-snug">
                      При объёме выше 100 BYN/мес на отметке <strong>80 BYN</strong> приходит SMS для оплаты промежуточного счёта в 1 клик (ЕРИП/карта) — линия продолжает работать без остановки.
                    </div>
                  )}

                  <div className="flex items-start gap-2.5 text-[13px] text-white/80">
                    <CheckCircleIcon size={18} className="text-[#6BFF91] shrink-0 mt-0.5" />
                    <span>
                      {paybackBookings === 1
                        ? 'По расчёту стоимость минут окупается с 1-й сохранённой записи.'
                        : `По расчёту стоимость минут окупается с первых ${paybackBookings} записей.`}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenAuth()}
                  className="w-full h-12 px-6 rounded-full bg-white hover:bg-[#6BFF91] text-black text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <span>Оставить заявку</span>
                  <ArrowRightUpIcon size={17} />
                </button>
              </div>
            </div>
          </ScrollReveal>
        </div>

        {/* PART 2: Unified Postpaid BYN Pricing */}
        <div id="pricing" className="pt-8 space-y-12 scroll-mt-24">
          <div className="max-w-2xl space-y-4">
            <h2 className="font-display font-bold text-[#1d1d1f] text-[40px] sm:text-[62px] lg:text-[72px] leading-[0.96] tracking-[-0.045em]">
              Без абонплаты.
              <br />
              Оплата по факту
            </h2>
            <p className="text-[15px] sm:text-[16px] leading-relaxed text-[#525252]">
              Никаких пакетов сгорающих минут и обязательного срока договора: инженер за 1–2 рабочих дня настраивает сценарий под ваш прайс и облачную АТС, а вы оплачиваете только состоявшиеся секунды разговоров (ИП Беляков К. О., УНП 193991846, без НДС).
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Left 7 Cols: Featured Unified Postpaid Card */}
            <ScrollReveal delayMs={0} className="lg:col-span-7">
              <div className="h-full rounded-[28px] bg-[#141416] text-white p-7 sm:p-9 lg:p-10 flex flex-col justify-between gap-8">
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[13.5px] font-medium text-white/70">
                      Единый тариф постоплаты
                    </span>
                    <span className="text-[12px] font-semibold px-3 py-1 rounded-full bg-white/12 text-white">
                      Без абонплаты
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-1">
                    <div className="rounded-[20px] bg-white/[0.06] border border-white/[0.1] p-5">
                      <div className="text-[12.5px] font-medium text-white/65">
                        Настройка и абонплата
                      </div>
                      <div className="mt-2 flex items-baseline gap-1.5">
                        <span className="font-display text-[44px] font-extrabold leading-none tracking-[-0.04em] text-white">
                          0
                        </span>
                        <span className="text-[13.5px] font-medium text-white/65">
                          BYN / мес
                        </span>
                      </div>
                      <p className="mt-2 text-[12.5px] text-white/70 leading-snug">
                        Инженер собирает сценарий, подключает АТС и CRM за 1–2 рабочих дня
                      </p>
                    </div>

                    <div className="rounded-[20px] bg-white/[0.08] border border-white/20 p-5">
                      <div className="text-[12.5px] font-medium text-white/80">
                        Посекундная ставка
                      </div>
                      <div className="mt-2 flex items-baseline gap-1.5">
                        <span className="font-display text-[44px] font-extrabold leading-none tracking-[-0.04em] text-white">
                          0.65
                        </span>
                        <span className="text-[13.5px] font-medium text-white/75">
                          BYN / мин · без НДС
                        </span>
                      </div>
                      <p className="mt-2 text-[12.5px] text-white/70 leading-snug">
                        Гудки, автоответчики и сбросы до 5 сек — 0 BYN · с 6-й сек посекундно без мин. порога
                      </p>
                    </div>
                  </div>

                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 border-t border-white/[0.12] text-[13.5px] text-white/85">
                    <li className="flex items-start gap-2.5">
                      <CheckCircleIcon size={17} className="text-[#6BFF91] shrink-0 mt-0.5" />
                      <span>Сценарий по вашему прайсу, расписанию и правилам перевода на людей</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <CheckCircleIcon size={17} className="text-[#6BFF91] shrink-0 mt-0.5" />
                      <span>Ваш номер А1, МТС, Белтелеком (до 10 одновременных звонков)</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <CheckCircleIcon size={17} className="text-[#6BFF91] shrink-0 mt-0.5" />
                      <span>Запись в YCLIENTS / Google Календарь + карточки в Telegram</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <CheckCircleIcon size={17} className="text-[#6BFF91] shrink-0 mt-0.5" />
                      <span>Отключение в любой день без штрафов (пауза в кабинете в 1 клик)</span>
                    </li>
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenAuth()}
                  className="w-full h-12 rounded-full bg-white hover:bg-[#6BFF91] text-black text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <span>Оставить заявку</span>
                  <ArrowRightUpIcon size={17} />
                </button>
              </div>
            </ScrollReveal>

            {/* Right 5 Cols: Clean 3-Guarantee Summary Card (full details live in FAQ) */}
            <ScrollReveal delayMs={80} className="lg:col-span-5">
              <div className="h-full rounded-[28px] bg-[#F5F5F7] border border-black/[0.06] p-7 sm:p-9 flex flex-col justify-between gap-6">
                <div className="space-y-5">
                  <div className="inline-flex items-center gap-2 text-[13px] text-[#525252] font-medium">
                    <ShieldCheckIcon size={17} className="text-[#1d1d1f]" />
                    <span>Прозрачные условия</span>
                  </div>

                  <h3 className="font-display text-[26px] font-bold tracking-tight text-black leading-tight">
                    Без скрытых платежей и мелкого шрифта
                  </h3>

                  <div className="space-y-3 text-[13px]">
                    <div className="rounded-[18px] bg-white border border-black/[0.07] p-4">
                      <div className="font-semibold text-black">
                        Контроль бюджета 80 / 100 BYN
                      </div>
                      <p className="mt-1 text-[12.5px] text-[#525252] leading-snug">
                        На 80 BYN приходит SMS для оплаты в 1 клик (ЕРИП/карта); пауза срабатывает только на 100 BYN.
                      </p>
                    </div>

                    <div className="rounded-[18px] bg-white border border-black/[0.07] p-4">
                      <div className="font-semibold text-black">
                        Защита от лишних списаний
                      </div>
                      <p className="mt-1 text-[12.5px] text-[#525252] leading-snug">
                        Короткие звонки до 5 сек — 0 BYN, лимит разговора до 5 мин и фильтр циклических роботов-обзвонщиков.
                      </p>
                    </div>

                    <div className="rounded-[18px] bg-white border border-black/[0.07] p-4">
                      <div className="font-semibold text-black">
                        Официально для бухгалтерии РБ
                      </div>
                      <p className="mt-1 text-[12.5px] text-[#525252] leading-snug">
                        ИП Беляков К. О. (УНП 193991846), расчёты без НДС по безналу (р/с), через bePaid или ЕРИП, акты по пост. Минфина № 13.
                      </p>
                    </div>
                  </div>
                </div>

                <a
                  href="#faq"
                  className="pt-3 border-t border-black/[0.08] font-mono text-[11px] text-[#525252] hover:text-black transition-colors inline-flex items-center justify-between gap-2"
                >
                  <span>Подробности про SIP-подключение и налоги — в FAQ</span>
                  <ArrowRightUpIcon size={14} />
                </a>
              </div>
            </ScrollReveal>
          </div>
        </div>
      </div>
    </section>
  );
};
