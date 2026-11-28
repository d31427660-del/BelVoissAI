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
}

export const ValueAndPricing: React.FC<ValueAndPricingProps> = ({ onOpenAuth }) => {
  // Interactive Value Calculator State (BYN)
  const [callsPerDay, setCallsPerDay] = useState<number>(30);
  const [missedPercent, setMissedPercent] = useState<number>(20);
  const [averageCheck, setAverageCheck] = useState<number>(80);
  const [conversionPercent, setConversionPercent] = useState<number>(40);

  // Calculator math (unified 0.65 BYN/min postpaid rate, 0 BYN/mo fixed fee)
  const callsPerMonth = callsPerDay * 30;
  const missedCallsPerMonth = Math.round(callsPerMonth * (missedPercent / 100));
  const savedBookings = Math.round(missedCallsPerMonth * (conversionPercent / 100));
  const savedRevenueMonth = savedBookings * averageCheck;
  const estimatedMinutesMonth = Math.max(1, Math.round(missedCallsPerMonth * 1.5));
  const effectiveRate = 0.65;
  const voxiCostMonth = Math.max(1, Math.round(estimatedMinutesMonth * effectiveRate));
  const netGainMonth = Math.max(0, savedRevenueMonth - voxiCostMonth);
  const paybackBookings = averageCheck > 0 ? Math.max(1, Math.ceil(voxiCostMonth / averageCheck)) : 1;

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
              КАЛЬКУЛЯТОР ЦЕННОСТИ · BYN
            </span>
            <div className="hidden sm:block h-px flex-1 bg-black/[0.08]" aria-hidden="true" />
            <span className="font-mono text-[11px] tracking-[0.11em] uppercase text-[#737373] shrink-0">
              РАСЧЁТ ОКУПАЕМОСТИ
            </span>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <h2 className="font-display font-bold text-black text-[40px] sm:text-[62px] lg:text-[80px] leading-[0.95] tracking-[-0.045em] max-w-3xl">
              Сколько выручки
              <br />
              остаётся в кассе
            </h2>

            <p className="max-w-sm text-[15px] sm:text-[16px] leading-relaxed text-[#525252]">
              Подставьте объём звонков и средний чек вашей компании — калькулятор покажет
              сохранённую выручку в BYN и стоимость Voxi.by в месяц.
            </p>
          </div>

          <ScrollReveal>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              {/* Left 7 Cols: Crisp Controls Card */}
              <div className="lg:col-span-7 rounded-[28px] bg-[#F5F5F5] border border-black/[0.08] p-7 sm:p-9 lg:p-10 flex flex-col justify-between gap-8">
                <div className="space-y-7">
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
                        Доля пропущенных вызовов (вечер, пик, выходные)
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
                      <span>20% (оценка в часы пик)</span>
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

                  {/* Conversion Model Selector */}
                  <div className="space-y-2 pt-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[13.5px] sm:text-[14px] font-medium text-black">
                        Допущение конверсии звонка в запись
                      </span>
                      <div
                        role="group"
                        aria-label="Доля конверсии отвеченных звонков в запись"
                        className="inline-flex items-center gap-1 p-1 rounded-full bg-white border border-black/[0.08]"
                      >
                        {[
                          { pct: 20, label: '20% осторожно' },
                          { pct: 30, label: '30%' },
                          { pct: 40, label: '40% базовая' },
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
                  </div>
                </div>

                {/* Model Assumption Note */}
                <div className="pt-5 border-t border-black/[0.08] text-[12px] text-[#525252] leading-relaxed">
                  Внутренняя оценочная модель Voxi.by: расчёт строится при выбранной доле записи ({conversionPercent}%) и средней длительности разговора 1,5 мин (речь клиента + ответы бота). Если среди вызовов много справочных или повторных обращений, выберите 20–30%.
                </div>
              </div>

              {/* Right 5 Cols: Pure Obsidian Value Summary */}
              <div className="lg:col-span-5 rounded-[28px] bg-[#0A0A0A] text-white p-7 sm:p-9 lg:p-10 flex flex-col justify-between gap-7">
                <div className="space-y-6">
                  <div>
                    <span className="editorial-mono text-white/55">
                      ОЦЕНКА СОХРАНЁННОЙ ВЫРУЧКИ В МЕСЯЦ
                    </span>
                    <div className="mt-2 font-display text-[42px] sm:text-[52px] font-extrabold leading-none tracking-[-0.04em] text-[#6BFF91] tabular-nums">
                      +{netGainMonth.toLocaleString('ru-RU')} BYN
                    </div>
                    <p className="mt-2 text-[13px] text-white/65">
                      расчётный эффект за вычетом стоимости минут Voxi.by (без НДС)
                    </p>
                  </div>

                  <dl className="space-y-3.5 border-y border-white/[0.1] py-5 text-[13.5px]">
                    <div className="flex items-center justify-between gap-4">
                      <dt className="text-white/65">Принятых пропущенных вызовов</dt>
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
                      <dt className="text-white/65">Время диалогов (~1.5 мин/звонок)</dt>
                      <dd className="font-mono text-white/85 tabular-nums">
                        ~{estimatedMinutesMonth} мин · {effectiveRate.toFixed(2)} BYN/мин
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-4 pt-2 border-t border-white/[0.08]">
                      <dt className="text-white/80 font-medium">Расчётная стоимость Voxi (без НДС)</dt>
                      <dd className="font-mono font-semibold text-[#D8E738] tabular-nums">
                        ~{voxiCostMonth} BYN / мес
                      </dd>
                    </div>
                  </dl>

                  <div className="flex items-start gap-2.5 text-[13px] text-white/80">
                    <CheckCircleIcon size={18} className="text-[#6BFF91] shrink-0 mt-0.5" />
                    <span>
                      {paybackBookings === 1
                        ? 'По расчёту сервис окупается с 1-й дополнительной записи клиента.'
                        : `По расчёту сервис окупается с первых ${paybackBookings} записей.`}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenAuth()}
                  className="w-full h-12 px-6 rounded-full bg-white hover:bg-[#6BFF91] text-black text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <span>Подключить под ключ</span>
                  <ArrowRightUpIcon size={17} />
                </button>
              </div>
            </div>
          </ScrollReveal>
        </div>

        {/* PART 2: Unified Turnkey Postpaid BYN Pricing */}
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
                0 BYN за старт.
                <br />
                Оплата в конце месяца
              </h2>
              <p className="text-[15px] leading-relaxed text-[#525252]">
                Никаких пакетов сгорающих минут и ежемесячной абонплаты: мы бесплатно настраиваем ИИ-перехватчика под ваш прайс и номер РБ, а вы платите только за фактическое время разговоров по счёту в конце месяца (без НДС, ИП Беляков К. О., УНП 193991846).
              </p>
            </div>

            <div className="shrink-0 inline-flex items-center gap-2.5 px-4 py-2.5 rounded-full bg-[#F5F5F5] border border-black/[0.08] font-mono text-[11.5px] font-semibold text-black">
              <span className="w-2 h-2 rounded-full bg-[#10B981]" aria-hidden="true" />
              <span>ПОД КЛЮЧ · БЕЗ АБОНПЛАТЫ</span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Left 7 Cols: Featured Obsidian Unified Postpaid Card */}
            <ScrollReveal delayMs={0} className="lg:col-span-7">
              <div className="h-full rounded-[28px] bg-[#0A0A0A] text-white p-7 sm:p-9 lg:p-10 flex flex-col justify-between gap-8">
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="editorial-mono text-[#6BFF91]">
                      ИИ-ПЕРЕХВАТЧИК ПОД КЛЮЧ · ПОСТОПЛАТА
                    </span>
                    <span className="font-mono text-[11px] font-semibold uppercase tracking-wider px-3 py-1 rounded-full bg-[#D8E738] text-black">
                      0 BYN / МЕС АБОНПЛАТА
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-1">
                    <div className="rounded-[20px] bg-white/[0.06] border border-white/[0.1] p-5">
                      <div className="font-mono text-[11px] uppercase tracking-wider text-white/60">
                        Запуск и абонплата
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
                        Инженеры Voxi.by сами собирают промпт, подключают АТС и CRM
                      </p>
                    </div>

                    <div className="rounded-[20px] bg-white/[0.06] border border-[#6BFF91]/35 p-5">
                      <div className="font-mono text-[11px] uppercase tracking-wider text-[#6BFF91]">
                        Единая ставка по факту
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
                        Посекундно после 15 сек · гудки до ответа и сбросы — 0 BYN
                      </p>
                    </div>
                  </div>

                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-4 border-t border-white/[0.12] text-[13.5px] text-white/85">
                    <li className="flex items-start gap-2.5">
                      <CheckCircleIcon size={17} className="text-[#6BFF91] shrink-0 mt-0.5" />
                      <span>Настройка прайса, скрипта и правил записи инженером Voxi.by</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <CheckCircleIcon size={17} className="text-[#6BFF91] shrink-0 mt-0.5" />
                      <span>Подключение вашего номера А1, МТС, Белтелеком (до 10 линий)</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <CheckCircleIcon size={17} className="text-[#6BFF91] shrink-0 mt-0.5" />
                      <span>Прямая запись в YCLIENTS / Google Календарь + заявки в Telegram</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <CheckCircleIcon size={17} className="text-[#6BFF91] shrink-0 mt-0.5" />
                      <span>Счёт 1-го числа в 00:05 · 7 дней на оплату · акты по Минфину № 13</span>
                    </li>
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenAuth()}
                  className="w-full h-12 rounded-full bg-white hover:bg-[#6BFF91] text-black text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <span>Оставить заявку на подключение под ключ</span>
                  <ArrowRightUpIcon size={17} />
                </button>
              </div>
            </ScrollReveal>

            {/* Right 5 Cols: Postpaid Safety Ceiling & Anti-Spam Protection */}
            <ScrollReveal delayMs={80} className="lg:col-span-5">
              <div className="h-full rounded-[28px] bg-[#F5F5F5] border border-black/[0.08] p-7 sm:p-9 flex flex-col justify-between gap-6">
                <div className="space-y-5">
                  <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.1em] text-[#1C3B36] font-semibold">
                    <ShieldCheckIcon size={17} />
                    <span>ЗАЩИТА БЮДЖЕТА КАК В КОРП. МТС</span>
                  </div>

                  <div>
                    <h3 className="font-display text-[26px] font-bold tracking-tight text-black leading-tight">
                      Порог безопасности 100 BYN и защита от скликивания
                    </h3>
                    <p className="mt-2 text-[13.5px] text-[#525252] leading-relaxed">
                      Вы спокойно платите 1-го числа по факту (например, наговорили на 55 BYN — оплатили 55 BYN). А чтобы ни зависшая линия, ни спам-звонки никогда не раздули ваш счёт, встроены 3 автоматических предохранителя:
                    </p>
                  </div>

                  <div className="space-y-3 text-[13px]">
                    <div className="rounded-[18px] bg-white border border-black/[0.07] p-4">
                      <div className="font-semibold text-black">
                        1. Порог постоплаты — 100 BYN (~153 мин)
                      </div>
                      <p className="mt-1 text-[12.5px] text-[#525252] leading-snug">
                        Если при шквале обращений набежало 100 BYN внутри месяца, руководителю приходит SMS со ссылкой на оплату в 1 клик (ЕРИП / карта без входа в кабинет).
                      </p>
                    </div>

                    <div className="rounded-[18px] bg-white border border-black/[0.07] p-4">
                      <div className="font-semibold text-black">
                        2. Лимит 3,5 минуты на один разговор
                      </div>
                      <p className="mt-1 text-[12.5px] text-[#525252] leading-snug">
                        Даже если абонент забыл положить трубку в кармане, линия автоматически завершит вызов и не сожжёт лишние минуты.
                      </p>
                    </div>

                    <div className="rounded-[18px] bg-white border border-black/[0.07] p-4">
                      <div className="font-semibold text-black">
                        3. Антиспам: до 3 перехватов в час с 1 номера
                      </div>
                      <p className="mt-1 text-[12.5px] text-[#525252] leading-snug">
                        Роботы-обзвонщики и автоответчики отсекаются за 0 BYN до начала тарификации.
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
                  <span>Как считаются и округляются минуты</span>{' '}
                  <span className="font-mono text-[10.5px] px-2 py-0.5 rounded-full bg-white border border-black/[0.08]">
                    Посекундно · 0.65 BYN/мин
                  </span>
                </div>
                <p className="text-[#525252] leading-relaxed">
                  Тарификация посекундная (с точностью до 0,01 мин после минимального порога 15 сек на состоявшийся звонок), без округления до целых минут. Считается общее время диалога с момента ответа — и речь клиента, и ответы бота. Гудки до снятия трубки, сбросы и автоответчики — 0 BYN.
                </p>
              </div>
            </div>

            <div className="rounded-[22px] bg-[#F5F5F5] border border-black/[0.06] p-6 flex items-start gap-4">
              <span className="w-10 h-10 rounded-[12px] bg-white border border-black/[0.08] flex items-center justify-center text-black shrink-0">
                <PhoneCallingRoundedIcon size={19} />
              </span>
              <div className="space-y-1 text-[13px]">
                <div className="flex flex-wrap items-center gap-2 font-semibold text-black">
                  <span>Кто платит за переадресацию вызова</span>{' '}
                  <span className="font-mono text-[10.5px] px-2 py-0.5 rounded-full bg-white border border-black/[0.08]">
                    Оператор связи
                  </span>
                </div>
                <p className="text-[#525252] leading-relaxed">
                  При подключении через условную переадресацию пропущенных вызовов переадресованный звонок оплачивается вашей компанией своему оператору (А1, МТС, Белтелеком) по тарифу вашей SIM-карты или линии. При прямом SIP-подключении облачной АТС плата за переадресацию не взимается.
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
                    0 BYN / мес
                  </span>
                </div>
                <p className="text-[#525252] leading-relaxed">
                  Прямое бесплатное подключение доступно юрлицам и ИП на корпоративных тарифах с услугой «Виртуальная АТС» у А1 или «Облачная АТС» у МТС, а также на номерах Unitalk и IMS «Белтелеком». На обычных SIM-картах без облачной АТС наши инженеры настраивают условную переадресацию.
                </p>
              </div>
            </div>

            <div className="rounded-[22px] bg-[#F5F5F5] border border-black/[0.06] p-6 flex items-start gap-4">
              <span className="w-10 h-10 rounded-[12px] bg-white border border-black/[0.08] flex items-center justify-center text-black shrink-0">
                <DocumentTextIcon size={19} />
              </span>
              <div className="space-y-1 text-[13px]">
                <div className="flex flex-wrap items-center gap-2 font-semibold text-black">
                  <span>Закрывающие документы и статус без НДС</span>{' '}
                  <span className="font-mono text-[10.5px] px-2 py-0.5 rounded-full bg-[#D8E738] text-black">
                    Минфин № 13 · без НДС
                  </span>
                </div>
                <p className="text-[#525252] leading-relaxed">
                  Публичный договор с резидентом РБ — ИП Беляков К. О. (УНП 193991846), расчёты <strong>без НДС</strong> согласно НК РБ. По итогам месяца в кабинете руководителя формируются <strong>односторонние акты оказанных услуг</strong> в соответствии с постановлением Минфина РБ № 13.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
