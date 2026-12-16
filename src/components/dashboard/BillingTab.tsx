import React, { useState, useRef, useEffect } from 'react';
import {
  WalletMoneyIcon,
  Card2Icon as CreditCardIcon,
  ShieldCheckIcon,
  DocumentTextIcon,
  CheckCircleIcon,
  CloseCircleIcon,
} from '@solar-icons/react/bold-duotone';
import { MonthlyInvoice, SipSettings, UserSession } from '../../types';

interface BillingTabProps {
  user: UserSession;
  sipSettings: SipSettings;
}

const FIXED_RATE_BYN = 0.65;
const FIXED_LIMIT_BYN = 100.0;

const RU_MONTHS_NOMINATIVE = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
];

function formatPeriodMonth(
  periodYm?: string | null,
  style: 'title' | 'lower' = 'title'
): string {
  if (!periodYm) return style === 'title' ? 'Текущий месяц' : 'текущий месяц';
  const match = /^(\d{4})-(\d{2})$/.exec(periodYm.trim());
  if (!match) return periodYm;
  const year = match[1];
  const monthIdx = Number(match[2]) - 1;
  const monthName = RU_MONTHS_NOMINATIVE[monthIdx];
  if (!monthName) return periodYm;
  const formatted = style === 'lower' ? monthName.toLowerCase() : monthName;
  return `${formatted} ${year}`;
}

export const BillingTab: React.FC<BillingTabProps> = ({ user }) => {
  const billing = user.billing;
  const invoices = billing?.invoices || [];
  const currentOpenInvoice =
    billing?.currentInvoice || invoices.find((inv) => inv.status === 'open') || null;
  const unpaidClosedInvoices = invoices
    .filter((inv) => (inv.status === 'issued' || inv.status === 'overdue') && inv.remainingDueByn >= 0.5)
    .sort((a, b) => {
      if (a.status !== b.status) return a.status === 'overdue' ? -1 : 1;
      return a.periodYm.localeCompare(b.periodYm);
    });
  const defaultTargetInvoice = unpaidClosedInvoices[0] || currentOpenInvoice;
  const freeMinutesRemaining = billing?.freeMinutesRemaining ?? user.balanceMinutes ?? 0;

  const effectiveRateByn = user.ratePerMinute && user.ratePerMinute > 0 ? user.ratePerMinute : FIXED_RATE_BYN;
  const creditLimitByn = billing?.creditLimitByn && billing.creditLimitByn > 0 ? billing.creditLimitByn : FIXED_LIMIT_BYN;
  const warningThresholdByn = Math.round(creditLimitByn * 0.8);
  const isCustomTariff =
    Math.abs(effectiveRateByn - FIXED_RATE_BYN) > 0.001 ||
    Math.abs(creditLimitByn - FIXED_LIMIT_BYN) > 0.01;

  const billableMinsThisMonth = currentOpenInvoice?.billableMinutes ?? 0;
  const currentMonthAmountByn =
    currentOpenInvoice?.totalAmountByn ?? +(billableMinsThisMonth * effectiveRateByn).toFixed(2);
  const unpaidDebtByn = billing
    ? billing.unpaidDebtByn
    : +(billableMinsThisMonth * effectiveRateByn).toFixed(2);
  const isSuspended =
    billing?.billingStatus === 'suspended' || unpaidDebtByn >= creditLimitByn;
  const limitPercent = Math.min(100, Math.max(0, (unpaidDebtByn / creditLimitByn) * 100));

  const [paymentMethod, setPaymentMethod] = useState<'card' | 'erip' | 'bank'>('card');
  const [copiedIban, setCopiedIban] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedActInvoice, setSelectedActInvoice] = useState<MonthlyInvoice | null>(null);
  const [selectedBankInvoice, setSelectedBankInvoice] = useState<MonthlyInvoice | null>(null);
  const actDialogRef = useRef<HTMLDialogElement>(null);
  const bankInvoiceDialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = actDialogRef.current;
    if (!dialog) return;
    if (selectedActInvoice) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [selectedActInvoice]);

  useEffect(() => {
    const dialog = bankInvoiceDialogRef.current;
    if (!dialog) return;
    if (selectedBankInvoice) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [selectedBankInvoice]);

  const activeAmountByn = defaultTargetInvoice
    ? defaultTargetInvoice.remainingDueByn
    : unpaidDebtByn;
  const currentMonthLower = formatPeriodMonth(billing?.currentPeriodYm, 'lower');
  const activePeriodHuman = defaultTargetInvoice
    ? formatPeriodMonth(defaultTargetInvoice.periodYm, 'lower')
    : currentMonthLower;

  const dueContextText = (() => {
    if (unpaidClosedInvoices.length > 0 && defaultTargetInvoice) {
      const prefix =
        defaultTargetInvoice.status === 'overdue' ? 'Просроченный счёт' : 'Выставленный счёт';
      return `${prefix} за ${activePeriodHuman} · № ${defaultTargetInvoice.invoiceNumber}`;
    }
    if (activeAmountByn >= 0.5) {
      return `Начислено за ${activePeriodHuman} · можно оплатить сейчас или 1–7 числа`;
    }
    return `Задолженности нет · ${currentMonthLower}`;
  })();

  const handleCopyIban = () => {
    void navigator.clipboard?.writeText('BY88ALFA30132G19399184600000');
    setCopiedIban(true);
    window.setTimeout(() => setCopiedIban(false), 2200);
  };

  const handlePayInvoice = async (targetInvoice?: MonthlyInvoice) => {
    setErrorMsg(null);
    const inv = targetInvoice || defaultTargetInvoice;
    const due = inv ? inv.remainingDueByn : activeAmountByn;

    if (paymentMethod === 'bank') {
      if (inv && inv.totalAmountByn > 0) {
        setSelectedBankInvoice(inv);
      } else {
        handleCopyIban();
      }
      return;
    }

    if (due < 0.5) {
      setErrorMsg('По текущему месяцу сумма к оплате меньше 0.50 BYN.');
      return;
    }

    setIsProcessing(true);
    try {
      const response = await fetch('/api/bepaid-checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          paymentMethod,
          invoiceId: inv?.id || '',
          payEarly: !inv || inv.status === 'open',
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (response.ok && data?.redirectUrl) {
        window.location.href = data.redirectUrl;
        return;
      }

      setErrorMsg(
        data?.message ||
          data?.error ||
          'Платёжный шлюз bePaid временно недоступен. Попробуйте чуть позже или напишите нам в Telegram.'
      );
    } catch {
      setErrorMsg('Не удалось связаться с платёжным сервером bePaid.');
    } finally {
      setIsProcessing(false);
    }
  };

  const buildActHtml = (inv: MonthlyInvoice): string => {
    const esc = (val: string) =>
      String(val || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const company = esc(user.companyName || 'Заказчик');
    const unp = esc(user.unp || '');
    const legalAddress = esc(user.legalAddress || '');
    const bankIban = esc(user.bankIban || '');
    const bankBic = esc(user.bankBic || '');
    const bankName = esc(user.bankName || '');
    const signatory = esc(user.signatoryName || '');
    const customerBankDetails = [
      bankIban ? `р/с ${bankIban}` : '',
      bankName,
      bankBic ? `БИК ${bankBic}` : '',
    ]
      .filter(Boolean)
      .join(', ');
    const invNum = esc(inv.invoiceNumber);
    const dateStr = esc(inv.paidAt?.split(' ')[0] || inv.issuedAt || new Date().toLocaleDateString('ru-RU'));

    return `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="utf-8">
<title>Акт сдачи-приёмки оказанных услуг № ${invNum}</title>
<style>
  body { font-family: Arial, sans-serif; font-size: 10pt; line-height: 1.45; color: #111; margin: 28px; }
  h1 { font-size: 13pt; margin: 0 0 8px 0; text-align: center; text-transform: uppercase; }
  .sub { text-align: center; font-size: 9.5pt; color: #444; margin-bottom: 18px; }
  table.act { width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 9.5pt; }
  table.act th, table.act td { border: 1px solid #222; padding: 6px 8px; }
  table.act th { background: #f3f3f3; text-align: center; }
  .right { text-align: right; }
  .center { text-align: center; }
  .signs { width: 100%; margin-top: 28px; border-collapse: collapse; }
  .signs td { width: 50%; vertical-align: top; padding-right: 16px; font-size: 9.5pt; }
</style>
</head>
<body>
  <h1>АКТ сдачи-приёмки оказанных услуг № ${invNum}</h1>
  <div class="sub">г. Минск • Дата составления: ${dateStr} г.</div>
  <p><strong>Исполнитель:</strong> Индивидуальный предприниматель Беляков Кирилл Олегович, УНП 193991846, Республика Беларусь, 220045, г. Минск, ул. Наполеона Орды, д. 11, кв. 58.</p>
  <p><strong>Заказчик:</strong> ${company}${unp ? `, УНП ${unp}` : ''}${legalAddress ? `, ${legalAddress}` : ''}${customerBankDetails ? `, ${customerBankDetails}` : ''}.</p>
  <p><strong>Основание:</strong> Публичный договор (оферта) возмездного оказания услуг Voxi.by за период ${esc(inv.periodYm)}.</p>
  <table class="act">
    <thead>
      <tr>
        <th style="width:6%">№</th>
        <th>Наименование оказанных услуг</th>
        <th style="width:12%">Кол-во</th>
        <th style="width:8%">Ед.</th>
        <th style="width:14%">Тариф (BYN)</th>
        <th style="width:16%">Сумма (BYN)</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td class="center">1</td>
        <td>Услуги доступа к голосовому ИИ-администратору телефонных вызовов Voxi.by за ${esc(inv.periodYm)}</td>
        <td class="center">${inv.billableMinutes.toFixed(2)}</td>
        <td class="center">мин.</td>
        <td class="right">${(inv.ratePerMinute && inv.ratePerMinute > 0 ? inv.ratePerMinute : effectiveRateByn).toFixed(2)}</td>
        <td class="right"><strong>${inv.totalAmountByn.toFixed(2)}</strong></td>
      </tr>
    </tbody>
  </table>
  <p class="right"><strong>Итого оказано услуг: ${inv.totalAmountByn.toFixed(2)} BYN (Без НДС согласно НК РБ).</strong></p>
  <p style="font-size:9pt;color:#333;">Первичный учётный документ составлен единолично в соответствии с постановлением Министерства финансов Республики Беларусь от 12.02.2018 № 13.</p>
  <table class="signs">
    <tr>
      <td><strong>ИСПОЛНИТЕЛЬ:</strong><br>ИП Беляков Кирилл Олегович<br>УНП 193991846</td>
      <td><strong>ЗАКАЗЧИК:</strong><br>${company}${unp ? `<br>УНП ${unp}` : ''}${legalAddress ? `<br>${legalAddress}` : ''}${customerBankDetails ? `<br>${customerBankDetails}` : ''}${signatory ? `<br>Подписант: ${signatory}` : ''}</td>
    </tr>
  </table>
</body>
</html>`;
  };

  const buildBankInvoiceHtml = (inv: MonthlyInvoice): string => {
    const esc = (val: string) =>
      String(val || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const company = esc(user.companyName || 'Заказчик');
    const unp = esc(user.unp || '');
    const legalAddress = esc(user.legalAddress || '');
    const bankIban = esc(user.bankIban || '');
    const bankBic = esc(user.bankBic || '');
    const bankName = esc(user.bankName || '');
    const customerBankDetails = [
      bankIban ? `Р/с <span class="mono">${bankIban}</span>` : '',
      bankName,
      bankBic ? `БИК <span class="mono">${bankBic}</span>` : '',
    ]
      .filter(Boolean)
      .join(', ');
    const invNum = esc(inv.invoiceNumber);
    const dateStr = esc(inv.issuedAt || new Date().toLocaleDateString('ru-RU'));
    const dueAmount = inv.remainingDueByn > 0 ? inv.remainingDueByn : inv.totalAmountByn;

    return `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="utf-8">
<title>Счёт на оплату № ${invNum}</title>
<style>
  body { font-family: Arial, sans-serif; font-size: 10pt; line-height: 1.45; color: #111; margin: 28px; }
  h1 { font-size: 13pt; margin: 0 0 6px 0; text-align: center; text-transform: uppercase; }
  .sub { text-align: center; font-size: 9.5pt; color: #444; margin-bottom: 18px; }
  .box { border: 1px solid #222; padding: 10px 12px; margin-bottom: 14px; font-size: 9.5pt; }
  table.inv { width: 100%; border-collapse: collapse; margin: 14px 0; font-size: 9.5pt; }
  table.inv th, table.inv td { border: 1px solid #222; padding: 6px 8px; }
  table.inv th { background: #f3f3f3; text-align: center; }
  .right { text-align: right; }
  .center { text-align: center; }
  .mono { font-family: "Courier New", monospace; font-weight: bold; }
</style>
</head>
<body>
  <h1>СЧЁТ НА ОПЛАТУ № ${invNum}</h1>
  <div class="sub">от ${dateStr} г. · г. Минск, Республика Беларусь</div>
  <div class="box">
    <div><strong>Поставщик (Получатель платежа):</strong> Индивидуальный предприниматель Беляков Кирилл Олегович</div>
    <div><strong>УНП:</strong> <span class="mono">193991846</span> · <strong>Юр. адрес:</strong> 220045, г. Минск, ул. Наполеона Орды, д. 11, кв. 58</div>
    <div><strong>Р/с (IBAN):</strong> <span class="mono">BY88ALFA30132G19399184600000</span></div>
    <div><strong>Банк:</strong> ЗАО «Альфа-Банк», г. Минск, <strong>БИК:</strong> <span class="mono">ALFABY2X</span></div>
  </div>
  <div class="box">
    <div><strong>Плательщик (Заказчик):</strong> ${company}${unp ? `, УНП <span class="mono">${unp}</span>` : ''}${legalAddress ? `, ${legalAddress}` : ''}</div>
    ${customerBankDetails ? `<div><strong>Банковские реквизиты плательщика:</strong> ${customerBankDetails}</div>` : ''}
    <div><strong>Основание:</strong> Публичный договор (оферта) возмездного оказания услуг Voxi.by за период ${esc(inv.periodYm)}</div>
    <div><strong>Назначение платежа:</strong> Оплата услуг доступа к платформе Voxi.by по счёту ${invNum} за ${esc(inv.periodYm)}, без НДС.</div>
  </div>
  <table class="inv">
    <thead>
      <tr>
        <th style="width:6%">№</th>
        <th>Наименование услуг</th>
        <th style="width:12%">Кол-во</th>
        <th style="width:8%">Ед.</th>
        <th style="width:14%">Тариф (BYN)</th>
        <th style="width:16%">Сумма (BYN)</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td class="center">1</td>
        <td>Услуги доступа к голосовому ИИ-администратору телефонных вызовов Voxi.by за ${esc(inv.periodYm)}</td>
        <td class="center">${inv.billableMinutes.toFixed(2)}</td>
        <td class="center">мин.</td>
        <td class="right">${(inv.ratePerMinute && inv.ratePerMinute > 0 ? inv.ratePerMinute : effectiveRateByn).toFixed(2)}</td>
        <td class="right"><strong>${dueAmount.toFixed(2)}</strong></td>
      </tr>
    </tbody>
  </table>
  <p class="right"><strong>Итого к оплате: ${dueAmount.toFixed(2)} BYN (Без НДС согласно НК РБ).</strong></p>
  <p style="font-size:9pt;color:#333;">Срок оплаты счёта: в течение 7 календарных дней. После зачисления средств по р/с статус счёта в кабинете обновляется автоматически/оператором, а закрывающий односторонний Акт (пост. Минфина РБ № 13) доступен в разделе «Счёт и оплата».</p>
  <p style="margin-top:24px;"><strong>Индивидуальный предприниматель</strong> _________________________ / К. О. Беляков /</p>
</body>
</html>`;
  };

  const handlePrintHtmlViaIframe = (html: string) => {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);
    const doc = iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(html);
      doc.close();
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    }
    window.setTimeout(() => {
      iframe.remove();
    }, 1500);
  };

  const handlePrintAct = (inv: MonthlyInvoice) => {
    setSelectedActInvoice(inv);
  };

  const handlePrintActViaIframe = (inv: MonthlyInvoice) => {
    handlePrintHtmlViaIframe(buildActHtml(inv));
  };

  const handleDownloadActHtml = (inv: MonthlyInvoice) => {
    const blob = new Blob([buildActHtml(inv)], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Act-${inv.invoiceNumber}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleDownloadBankInvoiceHtml = (inv: MonthlyInvoice) => {
    const blob = new Blob([buildBankInvoiceHtml(inv)], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Schet-${inv.invoiceNumber}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* 1. Unified Balance & Payment Hero */}
      <section
        id="payment-section"
        className="voxi-dot-surface p-5 sm:p-7 rounded-[24px] text-white border border-black scroll-mt-20"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-7 items-stretch">
          {/* Left column: Clear balance due, status & safety limit */}
          <div className="lg:col-span-7 flex flex-col justify-between gap-5">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-2 px-3 py-1 rounded-full font-mono text-[10.5px] uppercase tracking-[0.08em] font-semibold border ${
                    isSuspended
                      ? 'bg-[#FE432A]/20 text-[#FCA5A5] border-[#FE432A]/40'
                      : 'bg-[#6BFF91]/15 text-[#6BFF91] border-[#6BFF91]/30'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isSuspended ? 'bg-[#FE432A]' : 'bg-[#6BFF91]'
                    }`}
                  />
                  {isSuspended ? `Пауза · лимит ${creditLimitByn.toFixed(0)} BYN` : 'Линия активна'}
                </span>

                {user.unp && (
                  <span className="font-mono text-[11px] px-2.5 py-1 rounded-full bg-white/[0.08] border border-white/12 text-white/80">
                    УНП {user.unp}
                  </span>
                )}
              </div>

              <div>
                <h1 className="text-[13px] font-medium text-white/65">
                  К оплате
                </h1>
                <div className="mt-1 flex items-baseline gap-2.5 flex-wrap">
                  <span className="font-display text-4xl sm:text-[44px] font-bold text-white tracking-[-0.035em] leading-none tabular-nums">
                    {unpaidDebtByn.toFixed(2)}
                  </span>
                  <span className="font-mono text-base font-medium text-white/55">BYN</span>
                </div>
                <p className="text-[13px] text-white/75 mt-2 leading-snug">
                  {dueContextText}
                </p>
              </div>
            </div>

            {/* Credit limit progress */}
            <div
              className={`p-3.5 sm:p-4 rounded-[16px] border space-y-2 ${
                isSuspended
                  ? 'bg-[#FE432A]/15 border-[#FE432A]/35'
                  : 'bg-white/[0.05] border-white/10'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[12px]">
                <span className="text-white/70">Лимит постоплаты линии</span>
                <span className="font-mono font-semibold text-white tabular-nums">
                  {unpaidDebtByn.toFixed(2)} / {creditLimitByn.toFixed(0)} BYN
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    isSuspended ? 'bg-[#FE432A]' : limitPercent >= 80 ? 'bg-[#D8E738]' : 'bg-[#6BFF91]'
                  }`}
                  style={{ width: `${limitPercent}%` }}
                />
              </div>
              <p className="text-[11.5px] text-white/55">
                {isSuspended
                  ? 'Лимит исчерпан — оплатите счёт, и линия включится автоматически.'
                  : `На ${warningThresholdByn} BYN придёт уведомление в Telegram, пауза — только на ${creditLimitByn.toFixed(0)} BYN.`}
              </p>
            </div>
          </div>

          {/* Right column: Unified Payment Panel */}
          <div className="lg:col-span-5 rounded-[18px] bg-white/[0.06] border border-white/12 p-4 sm:p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12.5px] font-semibold text-white">Способ оплаты</span>
                <span className="font-mono text-[11px] text-white/55">Без НДС · BYN</span>
              </div>

              {/* Clean monochrome segmented control */}
              <div
                role="tablist"
                aria-label="Способ оплаты"
                className="grid grid-cols-3 gap-1 p-1 rounded-[14px] bg-black/55 border border-white/10"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={paymentMethod === 'card'}
                  onClick={() => {
                    setPaymentMethod('card');
                    setErrorMsg(null);
                  }}
                  className={`min-h-[38px] px-2.5 rounded-[10px] text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    paymentMethod === 'card'
                      ? 'bg-white text-black shadow-sm'
                      : 'text-white/70 hover:text-white'
                  }`}
                >
                  <CreditCardIcon size={15} />
                  <span>Карта</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={paymentMethod === 'erip'}
                  onClick={() => {
                    setPaymentMethod('erip');
                    setErrorMsg(null);
                  }}
                  className={`min-h-[38px] px-2.5 rounded-[10px] text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    paymentMethod === 'erip'
                      ? 'bg-white text-black shadow-sm'
                      : 'text-white/70 hover:text-white'
                  }`}
                >
                  <span>ЕРИП</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={paymentMethod === 'bank'}
                  onClick={() => {
                    setPaymentMethod('bank');
                    setErrorMsg(null);
                  }}
                  className={`min-h-[38px] px-2.5 rounded-[10px] text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    paymentMethod === 'bank'
                      ? 'bg-white text-black shadow-sm'
                      : 'text-white/70 hover:text-white'
                  }`}
                >
                  <DocumentTextIcon size={15} />
                  <span>Безнал</span>
                </button>
              </div>

              {paymentMethod === 'bank' ? (
                <div className="p-3.5 rounded-[14px] bg-black/45 border border-white/10 space-y-1.5 text-[12px]">
                  <div className="flex items-center justify-between gap-2 text-white/60">
                    <span>Получатель</span>
                    <span className="font-mono text-white/85">УНП 193991846</span>
                  </div>
                  <div className="font-semibold text-white">ИП Беляков Кирилл Олегович</div>
                  <div className="pt-1 border-t border-white/10">
                    <div className="text-[11px] text-white/55">Р/с (IBAN) · ЗАО «Альфа-Банк» · БИК ALFABY2X</div>
                    <div className="font-mono font-bold text-[12.5px] text-white tracking-tight break-all select-all mt-0.5">
                      BY88ALFA30132G19399184600000
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-3.5 rounded-[14px] bg-black/35 border border-white/[0.08] space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[12px]">
                    <span className="text-white/65">
                      {paymentMethod === 'card'
                        ? 'БЕЛКАРТ, Visa, Mastercard'
                        : 'Система «Расчёт» (ЕРИП)'}
                    </span>
                    <span className="font-mono text-white/55">bePaid</span>
                  </div>
                  <div className="flex items-baseline justify-between gap-2 pt-0.5">
                    <span className="text-[12px] text-white/55 truncate">
                      За {activePeriodHuman}
                    </span>
                    <span className="font-display text-lg font-bold text-white tabular-nums shrink-0">
                      {activeAmountByn.toFixed(2)} BYN
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Primary CTA Area */}
            <div className="space-y-2">
              {paymentMethod === 'bank' ? (
                <div className="flex flex-col sm:flex-row gap-2">
                  {defaultTargetInvoice && defaultTargetInvoice.totalAmountByn > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedBankInvoice(defaultTargetInvoice)}
                      className="flex-1 min-h-[46px] px-4 rounded-[14px] bg-white hover:bg-[#F0F0F0] text-black text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <DocumentTextIcon size={17} />
                      <span>Счёт на оплату</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleCopyIban}
                    className={`${
                      defaultTargetInvoice && defaultTargetInvoice.totalAmountByn > 0
                        ? 'sm:w-auto bg-white/10 hover:bg-white/15 text-white border border-white/15'
                        : 'w-full bg-white hover:bg-[#F0F0F0] text-black'
                    } min-h-[46px] px-4 rounded-[14px] text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer`}
                  >
                    <span>{copiedIban ? 'IBAN скопирован ✓' : 'Скопировать IBAN'}</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => void handlePayInvoice()}
                  disabled={isProcessing || activeAmountByn < 0.5}
                  className={`w-full min-h-[48px] px-5 rounded-[14px] text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
                    activeAmountByn < 0.5
                      ? 'bg-white/10 text-white/60 border border-white/10 cursor-default'
                      : 'bg-[#D8E738] hover:bg-[#CFDF2E] text-black cursor-pointer disabled:opacity-50'
                  }`}
                >
                  {activeAmountByn < 0.5 ? (
                    <>
                      <CheckCircleIcon size={17} className="text-[#6BFF91]" />
                      <span>Счёт оплачен · к оплате 0.00 BYN</span>
                    </>
                  ) : (
                    <>
                      <WalletMoneyIcon size={18} />
                      <span>
                        {isProcessing
                          ? 'Переход в bePaid...'
                          : paymentMethod === 'erip'
                          ? `Оплатить ${activeAmountByn.toFixed(2)} BYN через ЕРИП`
                          : `Оплатить ${activeAmountByn.toFixed(2)} BYN картой`}
                      </span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="mt-4 p-3.5 rounded-[14px] bg-[#FE432A]/15 border border-[#FE432A]/40 text-[#FECACA] text-[13px] font-medium"
          >
            {errorMsg}
          </div>
        )}
      </section>

      {/* 2. Light KPI Cards (matching SimpleOverviewTab) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {/* Card A: Minutes this month */}
        <div className="p-5 sm:p-6 rounded-[22px] bg-white border border-black/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.03)] flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-[13px] font-semibold text-[#525252]">
                Минуты за {currentMonthLower}
              </h2>
              <div className="mt-2 flex items-baseline gap-2 flex-wrap">
                <span className="font-display text-3xl font-bold text-black tracking-[-0.035em] tabular-nums">
                  {billableMinsThisMonth.toFixed(1)}
                </span>
                <span className="font-mono text-sm font-medium text-[#737373]">мин</span>
                <span className="text-[13px] text-[#737373] font-mono tabular-nums">
                  · {currentMonthAmountByn.toFixed(2)} BYN
                </span>
              </div>
            </div>

            {freeMinutesRemaining > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#6BFF91]/25 text-[#14532D] font-mono text-[11px] font-semibold shrink-0">
                Бонус: {freeMinutesRemaining.toFixed(1)} мин
              </span>
            )}
          </div>

          <p className="text-[12.5px] text-[#525252] leading-relaxed">
            Посекундный расчёт по факту разговора. Сбросы до 5 секунд и гудки не тарифицируются (0 BYN).
          </p>
        </div>

        {/* Card B: Tariff & Billing Terms */}
        <div className="p-5 sm:p-6 rounded-[22px] bg-white border border-black/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.03)] flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-[13px] font-semibold text-[#525252]">Ваш тариф</h2>
              <div className="mt-2 flex items-baseline gap-2 flex-wrap">
                <span className="font-display text-3xl font-bold text-black tracking-[-0.035em] tabular-nums">
                  {effectiveRateByn.toFixed(2)}
                </span>
                <span className="font-mono text-sm font-medium text-[#737373]">BYN / мин</span>
              </div>
            </div>

            <div className="flex flex-col items-end gap-1 shrink-0">
              <span className="font-mono text-[10.5px] font-bold text-black bg-[#D8E738] px-2.5 py-0.5 rounded-full">
                0 BYN / мес
              </span>
              {isCustomTariff && (
                <span className="font-mono text-[10.5px] text-[#525252]">
                  Персональные условия
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-[#525252]">
            <span>Без НДС</span>
            <span>·</span>
            <span>Лимит {creditLimitByn.toFixed(0)} BYN</span>
            <span>·</span>
            <span>Закрытие 1-го числа (+7 дней на оплату)</span>
          </div>
        </div>
      </div>

      {/* Compact Conditions / Legal Strip */}
      <div className="px-4 py-3 rounded-[16px] bg-[#F5F5F5] border border-black/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[12px] text-[#525252]">
        <div className="flex items-center gap-2">
          <ShieldCheckIcon size={16} className="text-black shrink-0" />
          <span>
            Платежи через <strong className="text-black">bePaid</strong> (Карта / ЕРИП) или по{' '}
            <strong className="text-black">р/с</strong> (ИП Беляков К. О., УНП 193991846). Односторонние акты по пост. Минфина РБ № 13.
          </span>
        </div>
        <span className="font-mono text-[11px] text-[#737373] shrink-0">
          Уведомление: {warningThresholdByn} BYN · Пауза: {creditLimitByn.toFixed(0)} BYN
        </span>
      </div>

      {/* 3. Monthly Invoices & Acts Table */}
      {invoices.length > 0 && (
        <section className="p-5 sm:p-6 rounded-[22px] bg-white border border-black/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
          <h2
            id="invoices-table-title"
            className="font-display text-[17px] font-bold text-black tracking-[-0.02em]"
          >
            История счетов и закрывающие акты РБ
          </h2>

          <div
            tabIndex={0}
            role="region"
            aria-labelledby="invoices-table-title"
            className="voxi-table-region"
          >
            <table className="voxi-responsive-table text-left text-[13px]">
              <caption className="visually-hidden">
                История ежемесячных счетов и закрывающих актов компании в BYN
              </caption>
              <thead>
                <tr className="border-b border-black/[0.1] font-mono text-[10.5px] uppercase tracking-[0.1em] text-[#737373]">
                  <th scope="col" className="py-3 pr-4 font-semibold">Период / Счёт</th>
                  <th scope="col" className="py-3 px-4 font-semibold">Минуты</th>
                  <th scope="col" className="py-3 px-4 font-semibold">Сумма</th>
                  <th scope="col" className="py-3 px-4 font-semibold">К оплате</th>
                  <th scope="col" className="py-3 px-4 font-semibold">Статус</th>
                  <th scope="col" className="py-3 pl-4 text-right font-semibold">Действия</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((inv) => (
                  <tr
                    key={inv.id}
                    className="border-b border-black/[0.06] last:border-b-0 hover:bg-[#F5F5F5]/70 transition-colors"
                  >
                    <th scope="row" className="py-3.5 pr-4 font-semibold text-black whitespace-nowrap">
                      {formatPeriodMonth(inv.periodYm, 'title')}{' '}
                      <span className="text-[#737373] font-mono text-[11px] font-normal">
                        ({inv.invoiceNumber})
                      </span>
                    </th>
                    <td data-label="Минуты" className="py-3.5 px-4 font-mono text-[#404040] whitespace-nowrap tabular-nums">
                      {inv.billableMinutes.toFixed(1)} мин
                    </td>
                    <td data-label="Сумма" className="py-3.5 px-4 font-mono text-black whitespace-nowrap tabular-nums">
                      {inv.totalAmountByn.toFixed(2)} BYN
                    </td>
                    <td data-label="К оплате" className="py-3.5 px-4 font-mono font-bold text-black whitespace-nowrap tabular-nums">
                      {inv.remainingDueByn.toFixed(2)} BYN
                    </td>
                    <td data-label="Статус" className="py-3.5 px-4 whitespace-nowrap">
                      {inv.status === 'paid' ? (
                        <span className="font-mono text-[10.5px] font-bold px-2.5 py-1 rounded-full bg-[#6BFF91] text-black">
                          Оплачен
                        </span>
                      ) : inv.status === 'overdue' ? (
                        <span className="font-mono text-[10.5px] font-bold px-2.5 py-1 rounded-full bg-[#FE432A] text-white">
                          Просрочен
                        </span>
                      ) : inv.status === 'issued' ? (
                        <span className="font-mono text-[10.5px] font-bold px-2.5 py-1 rounded-full bg-[#D8E738] text-black">
                          Выставлен
                        </span>
                      ) : (
                        <span className="font-mono text-[10.5px] font-semibold px-2.5 py-1 rounded-full bg-[#F5F5F5] text-black border border-black/[0.08]">
                          Текущий
                        </span>
                      )}
                    </td>
                    <td data-label="Действия" className="py-3.5 pl-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5 justify-end">
                        {inv.status !== 'paid' && inv.remainingDueByn >= 0.5 && (
                          <button
                            type="button"
                            disabled={isProcessing}
                            onClick={() => void handlePayInvoice(inv)}
                            className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#D8E738] text-black hover:bg-[#CFDF2E] text-[11.5px] font-semibold cursor-pointer disabled:opacity-40 transition-colors"
                          >
                            <span>Оплатить</span>
                          </button>
                        )}

                        {inv.totalAmountByn > 0 && (
                          <button
                            type="button"
                            onClick={() => setSelectedBankInvoice(inv)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F5F5F5] text-black hover:bg-[#E5E5E5] border border-black/[0.08] text-[11.5px] font-medium cursor-pointer transition-colors"
                            title="Счёт на оплату по безналу (р/с Альфа-Банк) для бухгалтерии"
                          >
                            <DocumentTextIcon size={13} />
                            <span>Счёт</span>
                          </button>
                        )}

                        {inv.totalAmountByn > 0 && (
                          <button
                            type="button"
                            onClick={() => handlePrintAct(inv)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F5F5F5] text-black hover:bg-black hover:text-white border border-black/[0.08] text-[11.5px] font-medium cursor-pointer transition-colors"
                            title="Односторонний акт выполненных работ (пост. Минфина РБ № 13)"
                          >
                            <DocumentTextIcon size={13} />
                            <span>Акт</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Native In-Page Printable Completion Act Modal (no popup blockers) */}
      <dialog
        ref={actDialogRef}
        {...({ closedby: 'any' } as React.DialogHTMLAttributes<HTMLDialogElement>)}
        aria-labelledby="client-act-modal-title"
        onClose={() => setSelectedActInvoice(null)}
        className="w-[calc(100%-1.5rem)] max-w-2xl rounded-[22px] bg-white border border-black/[0.12] shadow-2xl p-0 text-black backdrop:bg-black/65 backdrop:backdrop-blur-sm m-auto"
      >
        {selectedActInvoice && (
          <div>
            <div className="px-6 py-4 border-b border-black/[0.08] flex items-center justify-between gap-3">
              <div>
                <div className="font-mono text-[10.5px] uppercase tracking-wider text-[#737373]">
                  ПЕРВИЧНЫЙ УЧЁТНЫЙ ДОКУМЕНТ · ПОСТАНОВЛЕНИЕ МИНФИНА РБ № 13
                </div>
                <h2 id="client-act-modal-title" className="font-display text-base sm:text-lg font-bold text-black">
                  Акт сдачи-приёмки оказанных услуг № {selectedActInvoice.invoiceNumber}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Закрыть акт"
                onClick={() => setSelectedActInvoice(null)}
                className="w-9 h-9 rounded-full bg-[#F5F5F5] hover:bg-black hover:text-white text-[#525252] flex items-center justify-center cursor-pointer transition-colors"
              >
                <CloseCircleIcon size={18} />
              </button>
            </div>

            <div className="p-6 space-y-4 text-[13px] text-[#171717] leading-relaxed max-h-[68vh] overflow-y-auto">
              <div className="text-center border-b border-black/[0.08] pb-3">
                <div className="font-bold uppercase text-sm">
                  АКТ сдачи-приёмки оказанных услуг № {selectedActInvoice.invoiceNumber}
                </div>
                <div className="text-[12px] text-[#525252] mt-0.5">
                  г. Минск • Дата составления:{' '}
                  {selectedActInvoice.paidAt?.split(' ')[0] ||
                    selectedActInvoice.issuedAt ||
                    new Date().toLocaleDateString('ru-RU')}{' '}
                  г.
                </div>
              </div>

              <div className="space-y-1.5 text-[12.5px]">
                <p>
                  <strong>Исполнитель:</strong> Индивидуальный предприниматель Беляков Кирилл Олегович, УНП 193991846, Республика Беларусь, 220045, г. Минск, ул. Наполеона Орды, д. 11, кв. 58.
                </p>
                <p>
                  <strong>Заказчик:</strong> {user.companyName || 'Заказчик'}
                  {user.unp ? `, УНП ${user.unp}` : ''}
                  {user.legalAddress ? `, ${user.legalAddress}` : ''}
                  {user.bankIban ? `, р/с ${user.bankIban}` : ''}
                  {user.bankName ? `, ${user.bankName}` : ''}
                  {user.bankBic ? `, БИК ${user.bankBic}` : ''}.
                  {user.signatoryName ? ` (${user.signatoryName})` : ''}
                </p>
                <p>
                  <strong>Основание:</strong> Публичный договор (оферта) возмездного оказания услуг Voxi.by за период{' '}
                  {selectedActInvoice.periodYm}.
                </p>
              </div>

              <div className="overflow-x-auto rounded-[12px] border border-black/15">
                <table className="w-full text-left text-[12px] border-collapse">
                  <thead className="bg-[#F5F5F5] border-b border-black/15">
                    <tr>
                      <th className="p-2.5 font-semibold">Наименование услуги</th>
                      <th className="p-2.5 text-right font-semibold">Минуты</th>
                      <th className="p-2.5 text-right font-semibold">Тариф</th>
                      <th className="p-2.5 text-right font-semibold">Сумма (BYN)</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="p-2.5">
                        Услуги доступа к голосовому ИИ-администратору телефонных вызовов Voxi.by ({selectedActInvoice.periodYm})
                      </td>
                      <td className="p-2.5 text-right font-mono">{selectedActInvoice.billableMinutes.toFixed(2)} мин</td>
                      <td className="p-2.5 text-right font-mono">
                        {(selectedActInvoice.ratePerMinute && selectedActInvoice.ratePerMinute > 0
                          ? selectedActInvoice.ratePerMinute
                          : effectiveRateByn
                        ).toFixed(2)}
                      </td>
                      <td className="p-2.5 text-right font-mono font-bold">
                        {selectedActInvoice.totalAmountByn.toFixed(2)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="text-right font-bold text-[13.5px]">
                Итого оказано услуг: {selectedActInvoice.totalAmountByn.toFixed(2)} BYN (Без НДС согласно НК РБ)
              </div>

              <p className="text-[11.5px] text-[#525252] bg-[#F5F5F5] p-3 rounded-[12px]">
                Первичный учётный документ составлен единолично в соответствии с постановлением Министерства финансов Республики Беларусь от 12.02.2018 № 13.
              </p>
            </div>

            <div className="px-6 py-4 border-t border-black/[0.08] bg-[#F5F5F5] flex flex-wrap items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={() => handleDownloadActHtml(selectedActInvoice)}
                className="min-h-[40px] px-4 rounded-full bg-white hover:bg-[#EBEBEB] border border-black/[0.12] text-black text-xs font-semibold cursor-pointer"
              >
                Скачать акт (.html)
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handlePrintActViaIframe(selectedActInvoice)}
                  className="min-h-[40px] px-5 rounded-full bg-black hover:bg-[#222222] text-white text-xs font-semibold cursor-pointer"
                >
                  Печать / Сохранить PDF
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedActInvoice(null)}
                  className="min-h-[40px] px-4 rounded-full bg-white border border-black/[0.1] text-[#525252] hover:text-black text-xs font-medium cursor-pointer"
                >
                  Закрыть
                </button>
              </div>
            </div>
          </div>
        )}
      </dialog>
      {/* Native In-Page Printable Bank Transfer Invoice Modal (BYN / IBAN) */}
      <dialog
        ref={bankInvoiceDialogRef}
        {...({ closedby: 'any' } as React.DialogHTMLAttributes<HTMLDialogElement>)}
        aria-labelledby="client-bank-invoice-modal-title"
        onClose={() => setSelectedBankInvoice(null)}
        className="w-[calc(100%-1.5rem)] max-w-2xl rounded-[22px] bg-white border border-black/[0.12] shadow-2xl p-0 text-black backdrop:bg-black/65 backdrop:backdrop-blur-sm m-auto"
      >
        {selectedBankInvoice && (
          <div>
            <div className="px-6 py-4 border-b border-black/[0.08] flex items-center justify-between gap-3">
              <div>
                <div className="font-mono text-[10.5px] uppercase tracking-wider text-[#737373]">
                  БЕЗНАЛИЧНЫЙ РАСЧЁТ ДЛЯ БУХГАЛТЕРИИ · ЗАО «АЛЬФА-БАНК»
                </div>
                <h2 id="client-bank-invoice-modal-title" className="font-display text-base sm:text-lg font-bold text-black">
                  Счёт на оплату № {selectedBankInvoice.invoiceNumber}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Закрыть счёт"
                onClick={() => setSelectedBankInvoice(null)}
                className="w-9 h-9 rounded-full bg-[#F5F5F5] hover:bg-black hover:text-white text-[#525252] flex items-center justify-center cursor-pointer transition-colors"
              >
                <CloseCircleIcon size={18} />
              </button>
            </div>

            <div className="p-6 space-y-4 text-[13px] text-[#171717] leading-relaxed max-h-[68vh] overflow-y-auto">
              <div className="p-4 rounded-[14px] bg-[#F5F5F5] border border-black/[0.08] space-y-1.5 text-[12.5px]">
                <div>
                  <strong>Получатель:</strong> ИП Беляков Кирилл Олегович · УНП <span className="font-mono font-bold">193991846</span>
                </div>
                <div>
                  <strong>Р/с (IBAN):</strong>{' '}
                  <span className="font-mono font-bold text-black select-all">BY88ALFA30132G19399184600000</span>
                </div>
                <div>
                  <strong>Банк:</strong> ЗАО «Альфа-Банк», г. Минск · БИК <span className="font-mono font-bold">ALFABY2X</span>
                </div>
                <div>
                  <strong>Назначение платежа:</strong> Оплата услуг доступа к платформе Voxi.by по счёту{' '}
                  <span className="font-mono">{selectedBankInvoice.invoiceNumber}</span> за {selectedBankInvoice.periodYm}, без НДС.
                </div>
              </div>

              <div className="text-[12.5px] space-y-1">
                <div>
                  <strong>Плательщик:</strong> {user.companyName || 'Заказчик'}
                  {user.unp ? `, УНП ${user.unp}` : ''}
                  {user.legalAddress ? `, ${user.legalAddress}` : ''}
                </div>
                {(user.bankIban || user.bankName || user.bankBic) && (
                  <div>
                    <strong>Реквизиты плательщика:</strong>{' '}
                    {[
                      user.bankIban ? `р/с ${user.bankIban}` : '',
                      user.bankName || '',
                      user.bankBic ? `БИК ${user.bankBic}` : '',
                    ]
                      .filter(Boolean)
                      .join(', ')}
                  </div>
                )}
                <div>
                  <strong>Сумма к оплате:</strong>{' '}
                  <span className="font-mono font-bold text-base text-black">
                    {(selectedBankInvoice.remainingDueByn > 0
                      ? selectedBankInvoice.remainingDueByn
                      : selectedBankInvoice.totalAmountByn
                    ).toFixed(2)}{' '}
                    BYN
                  </span>{' '}
                  (Без НДС согласно НК РБ)
                </div>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-black/[0.08] bg-[#F5F5F5] flex flex-wrap items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={() => handleDownloadBankInvoiceHtml(selectedBankInvoice)}
                className="min-h-[40px] px-4 rounded-full bg-white hover:bg-[#EBEBEB] border border-black/[0.12] text-black text-xs font-semibold cursor-pointer"
              >
                Скачать счёт (.html)
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handlePrintHtmlViaIframe(buildBankInvoiceHtml(selectedBankInvoice))}
                  className="min-h-[40px] px-5 rounded-full bg-black hover:bg-[#222222] text-white text-xs font-semibold cursor-pointer"
                >
                  Печать / Сохранить PDF
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedBankInvoice(null)}
                  className="min-h-[40px] px-4 rounded-full bg-white border border-black/[0.1] text-[#525252] hover:text-black text-xs font-medium cursor-pointer"
                >
                  Закрыть
                </button>
              </div>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
};
