import React, { useState } from 'react';
import {
  CheckCircleIcon,
  ArrowRightUpIcon,
  PhoneCallingRoundedIcon,
  DocumentTextIcon,
  ClockCircleIcon,
  ShieldCheckIcon,
} from '@solar-icons/react/bold-duotone';
import { ScrollReveal } from './ScrollReveal';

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
          <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-4">
            <span className="font-mono text-[11px] tracking-[0.11em] uppercase text-black shrink-0">
              КАЛЬКУЛЯТОР ОКУПАЕМОСТИ · BYN
            </span>
            <div className="hidden sm:block h-px flex-1 bg-black/[0.08]" aria-hidden="true" />
            <span className="font-mono text-[11px] tracking-[0.11em] uppercase text-[#737373] shrink-0">
              ВЫРУЧКА ИЛИ МАРЖА НА ВЫБОР
            </span>
          </div>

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
                      onChange={(e) => setCallsPerDay(Number(e.target.value))}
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
                      onChange={(e) => setMissedPercent(Number(e.target.value))}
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
                      onChange={(e) => setAverageCheck(Number(e.target.value))}
                      className="voxi-editorial-slider"
                    />
                    <div className="flex justify-between font-mono text-[10.5px] text-[#737373]">
                      <span>20 BYN</span>
                      <span>150 BYN</span>
                      <span>300 BYN</span>
                      <span>500 BYN</span>
                    </div>
                  </div>

                  {/* Conversion & Margin Selectors */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                    <div className="space-y-1.5">
                      <span className="block text-[13px] font-medium text-black">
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
                      <span className="block text-[13px] font-medium text-black">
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
                </div>

                {/* Model Assumption Note */}
                <div className="pt-5 border-t border-black/[0.08] text-[12px] text-[#525252] leading-relaxed">
                  Допущения расчёта: базовая конверсия в запись — <strong>{conversionPercent}%</strong> (с учётом справочных и повторных звонков), средняя длительность диалога — 1,5 мин. Чтобы оценить чистую валовую прибыль за вычетом запчастей, материалов или зарплаты мастера, переключите режим с «100% оборот» на «50% маржа» или «35% маржа».
                </div>
              </div>

              {/* Right 5 Cols: Pure Obsidian Value Summary */}
              <div className="lg:col-span-5 rounded-[28px] bg-[#0A0A0A] text-white p-7 sm:p-9 lg:p-10 flex flex-col justify-between gap-7">
                <div className="space-y-6">
                  <div>
                    <span className="editorial-mono text-white/55">
                      {marginPercent === 100
                        ? 'ОЦЕНКА СОХРАНЁННОГО ОБОРОТА (ВЫРУЧКИ)'
                        : `ОЦЕНКА ВАЛОВОЙ ПРИБЫЛИ (МАРЖА ${marginPercent}%)`}
                    </span>
                    <div className="mt-2 font-display text-[42px] sm:text-[52px] font-extrabold leading-none tracking-[-0.04em] text-[#6BFF91] tabular-nums">
                      +{netGainMonth.toLocaleString('ru-RU')} BYN
                    </div>
                    <p className="mt-2 text-[13px] text-white/65">
                      за вычетом расчётного счёта Voxi.by (без НДС; без учёта тарифа вашего оператора за переадресацию SIM)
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
          <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-4">
            <span className="font-mono text-[11px] tracking-[0.11em] uppercase text-black shrink-0">
              ЕДИНЫЙ ТАРИФ ПОСТОПЛАТЫ · БЕЗ НДС
            </span>
            <div className="hidden sm:block h-px flex-1 bg-black/[0.08]" aria-hidden="true" />
            <span className="font-mono text-[11px] tracking-[0.11em] uppercase text-[#737373] shrink-0">
              ЕРИП · BEPAID · УНП 193991846
            </span>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-2xl space-y-4">
              <h2 className="font-display font-bold text-black text-[40px] sm:text-[62px] lg:text-[78px] leading-[0.95] tracking-[-0.045em]">
                Без абонплаты.
                <br />
                Оплата по факту
              </h2>
              <p className="text-[15px] leading-relaxed text-[#525252]">
                Никаких пакетов сгорающих минут и обязательного срока договора: инженер Voxi.by за 1–2 рабочих дня настраивает ИИ-администратора под ваш прайс и номер РБ, а вы оплачиваете только состоявшиеся секунды разговоров (ИП Беляков К. О., УНП 193991846, без НДС).
              </p>
            </div>

            <div className="shrink-0 inline-flex items-center gap-2.5 px-4 py-2.5 rounded-full bg-[#F5F5F5] border border-black/[0.08] font-mono text-[11.5px] font-semibold text-black">
              <span className="w-2 h-2 rounded-full bg-[#10B981]" aria-hidden="true" />
              <span>ЗАПУСК ЗА 1–2 ДНЯ · ОТМЕНА БЕЗ ШТРАФОВ</span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Left 7 Cols: Featured Obsidian Unified Postpaid Card */}
            <ScrollReveal delayMs={0} className="lg:col-span-7">
              <div className="h-full rounded-[28px] bg-[#0A0A0A] text-white p-7 sm:p-9 lg:p-10 flex flex-col justify-between gap-8">
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="editorial-mono text-[#6BFF91]">
                      ГОЛОСОВОЙ ИИ-АДМИНИСТРАТОР · ПОСТОПЛАТА
                    </span>
                    <span className="font-mono text-[11px] font-semibold uppercase tracking-wider px-3 py-1 rounded-full bg-[#D8E738] text-black">
                      БЕЗ АБОНПЛАТЫ
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-1">
                    <div className="rounded-[20px] bg-white/[0.06] border border-white/[0.1] p-5">
                      <div className="font-mono text-[11px] uppercase tracking-wider text-white/60">
                        Настройка и абонплата
                      </div>
                      <div className="mt-2 flex items-baseline gap-1.5">
                        <span className="font-display text-[44px] font-extrabold leading-none tracking-[-0.04em] text-white">
                          0
                        </span>
                        <span className="font-mono text-[13px] font-semibold text-white/65">
                          BYN / мес
                        </span>
                      </div>
                      <p className="mt-2 text-[12.5px] text-white/70 leading-snug">
                        Инженер собирает сценарий, подключает номер и CRM за 1–2 рабочих дня
                      </p>
                    </div>

                    <div className="rounded-[20px] bg-white/[0.06] border border-[#6BFF91]/35 p-5">
                      <div className="font-mono text-[11px] uppercase tracking-wider text-[#6BFF91]">
                        Посекундная ставка
                      </div>
                      <div className="mt-2 flex items-baseline gap-1.5">
                        <span className="font-display text-[44px] font-extrabold leading-none tracking-[-0.04em] text-[#6BFF91]">
                          0.65
                        </span>
                        <span className="font-mono text-[13px] font-semibold text-white/80">
                          BYN / мин · без НДС
                        </span>
                      </div>
                      <p className="mt-2 text-[12.5px] text-white/70 leading-snug">
                        Гудки, автоответчики и сбросы до 5 сек — 0 BYN · с 6-й сек посекундно без мин. порога
                      </p>
                    </div>
                  </div>

                  {/* Upfront Telecom Forwarding Disclosure right inside pricing card */}
                  <div className="rounded-[16px] bg-white/[0.05] border border-white/[0.1] px-4 py-3 text-[12.5px] text-white/80 leading-relaxed">
                    <strong className="text-white">Важно о связи оператора:</strong> при прямом SIP-подключении облачной АТС (А1, МТС, Unitalk, Белтелеком) доплат оператору за переадресацию нет. При условной переадресации с обычной SIM-карты переадресованные минуты оплачиваются вашему оператору связи по тарифу вашей SIM.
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
                      <span>Отключение в любой день без штрафов (пауза в кабинете или ##002#)</span>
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

            {/* Right 5 Cols: Transparent Postpaid Threshold, 5-Min Ceiling & Smart Anti-Spam */}
            <ScrollReveal delayMs={80} className="lg:col-span-5">
              <div className="h-full rounded-[28px] bg-[#F5F5F5] border border-black/[0.08] p-7 sm:p-9 flex flex-col justify-between gap-6">
                <div className="space-y-5">
                  <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.1em] text-[#1C3B36] font-semibold">
                    <ShieldCheckIcon size={17} />
                    <span>ПРОЗРАЧНЫЙ КОНТРОЛЬ СЧЁТА</span>
                  </div>

                  <div>
                    <h3 className="font-display text-[26px] font-bold tracking-tight text-black leading-tight">
                      Что происходит при высоком потоке звонков и достижении порога
                    </h3>
                    <p className="mt-2 text-[13.5px] text-[#525252] leading-relaxed">
                      При небольшом потоке вы оплачиваете счёт один раз — 1-го числа следующего месяца (7 дней на оплату). Для защиты бюджета работают 3 прозрачных правила:
                    </p>
                  </div>

                  <div className="space-y-3 text-[13px]">
                    <div className="rounded-[18px] bg-white border border-black/[0.07] p-4">
                      <div className="font-semibold text-black">
                        1. Уведомление на 80 BYN · пауза только на 100 BYN
                      </div>
                      <p className="mt-1 text-[12.5px] text-[#525252] leading-snug">
                        На <strong>80 BYN</strong> приходит SMS со ссылкой оплаты в 1 клик (ЕРИП/карта), а <strong>бот продолжает работать без остановки</strong>. Только если счёт достиг <strong>100 BYN</strong> без оплаты, ИИ-приём ставится на паузу до погашения (звонки остаются на вашей линии).
                      </p>
                    </div>

                    <div className="rounded-[18px] bg-white border border-black/[0.07] p-4">
                      <div className="font-semibold text-black">
                        2. Лимит до 5 минут и вежливое завершение
                      </div>
                      <p className="mt-1 text-[12.5px] text-[#525252] leading-snug">
                        5 минут достаточно для подробной консультации в клинике или автошколе. Если время истекло, бот не бросает трубку молча, а вежливо прощается и передаёт номер администратору для перезвона.
                      </p>
                    </div>

                    <div className="rounded-[18px] bg-white border border-black/[0.07] p-4">
                      <div className="font-semibold text-black">
                        3. Антиспам с защитой от обрывов связи
                      </div>
                      <p className="mt-1 text-[12.5px] text-[#525252] leading-snug">
                        Циклические роботы-обзвонщики (от 5 длинных дозвонов в час) отсекаются, но короткие обрывы сотовой связи короче 15 секунд не блокируют живого клиента.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-black/[0.08] font-mono text-[11px] text-[#525252]">
                  Договор с фиксацией УНП юрлица / ИП · оплата через bePaid и ЕРИП
                </div>
              </div>
            </ScrollReveal>
          </div>

          {/* Full Billing, Telecom & Accounting Clarity Grid (4 explicit disclosures) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="rounded-[22px] bg-[#F5F5F5] border border-black/[0.06] p-6 flex items-start gap-4">
              <span className="w-10 h-10 rounded-[12px] bg-white border border-black/[0.08] flex items-center justify-center text-black shrink-0">
                <ClockCircleIcon size={19} />
              </span>
              <div className="space-y-1 text-[13px]">
                <div className="flex flex-wrap items-center gap-2 font-semibold text-black">
                  <span>Честная посекундная тарификация с 6-й секунды</span>{' '}
                  <span className="font-mono text-[10.5px] px-2 py-0.5 rounded-full bg-white border border-black/[0.08]">
                    0,65 BYN/мин
                  </span>
                </div>
                <p className="text-[#525252] leading-relaxed">
                  Гудки до снятия трубки, автоответчики и короткие вызовы <strong>до 5 секунд включительно стоят 0 BYN</strong>. Начиная с 6-й секунды длительность считается строго посекундно (например, звонок 10 сек = ~0,11 BYN, 40 сек = ~0,43 BYN) без минимального 15-секундного порога и без округления до целых минут.
                </p>
              </div>
            </div>

            <div className="rounded-[22px] bg-[#F5F5F5] border border-black/[0.06] p-6 flex items-start gap-4">
              <span className="w-10 h-10 rounded-[12px] bg-white border border-black/[0.08] flex items-center justify-center text-black shrink-0">
                <PhoneCallingRoundedIcon size={19} />
              </span>
              <div className="space-y-1 text-[13px]">
                <div className="flex flex-wrap items-center gap-2 font-semibold text-black">
                  <span>Кто оплачивает переадресацию оператору</span>{' '}
                  <span className="font-mono text-[10.5px] px-2 py-0.5 rounded-full bg-white border border-black/[0.08]">
                    Тариф вашей SIM / SIP
                  </span>
                </div>
                <p className="text-[#525252] leading-relaxed">
                  При подключении через условную переадресацию с обычной SIM-карты переадресованный вызов тарифицируется вашим мобильным оператором (А1, МТС, Белтелеком) как исходящий звонок внутри РБ по вашему тарифу. При прямом SIP-подключении облачной АТС плата за переадресацию равна 0 BYN.
                </p>
              </div>
            </div>

            <div className="rounded-[22px] bg-[#F5F5F5] border border-black/[0.06] p-6 flex items-start gap-4">
              <span className="w-10 h-10 rounded-[12px] bg-white border border-black/[0.08] flex items-center justify-center text-black shrink-0">
                <PhoneCallingRoundedIcon size={19} />
              </span>
              <div className="space-y-1 text-[13px]">
                <div className="flex flex-wrap items-center gap-2 font-semibold text-black">
                  <span>На каких тарифах А1 и МТС работает прямой SIP</span>{' '}
                  <span className="font-mono text-[10.5px] px-2 py-0.5 rounded-full bg-[#6BFF91] text-black">
                    С 1-го гудка
                  </span>
                </div>
                <p className="text-[#525252] leading-relaxed">
                  Прямое внутреннее SIP-подключение (0 BYN за переадресацию) доступно юрлицам и ИП на корпоративных тарифах с услугой «Виртуальная АТС» у А1, «Облачная АТС» у МТС, а также на номерах Unitalk и Битрикс24. Для городских номеров «Белтелеком» и обычных SIM-карт без облачной АТС инженер настраивает условную переадресацию на вашу виртуальную SIP-линию.
                </p>
              </div>
            </div>

            <div className="rounded-[22px] bg-[#F5F5F5] border border-black/[0.06] p-6 flex items-start gap-4">
              <span className="w-10 h-10 rounded-[12px] bg-white border border-black/[0.08] flex items-center justify-center text-black shrink-0">
                <DocumentTextIcon size={19} />
              </span>
              <div className="space-y-1 text-[13px]">
                <div className="flex flex-wrap items-center gap-2 font-semibold text-black">
                  <span>Бухгалтерия, акты и учёт без НДС</span>{' '}
                  <span className="font-mono text-[10.5px] px-2 py-0.5 rounded-full bg-[#D8E738] text-black">
                    Минфин № 13 · без НДС
                  </span>
                </div>
                <p className="text-[#525252] leading-relaxed">
                  Договор с резидентом РБ — ИП Беляков К. О. (УНП 193991846), расчёты <strong>без НДС</strong> согласно НК РБ. Обратите внимание для компаний на ОСН (плательщиков НДС): <strong>входящий НДС к вычету не предъявляется</strong>, полная сумма одностороннего акта (пост. Минфина РБ № 13) относится на затраты.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
