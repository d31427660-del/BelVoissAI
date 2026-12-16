import React from 'react';

export const VOXI_EXECUTOR_DETAILS = {
  shortName: 'ИП Беляков Кирилл Олегович',
  fullName: 'Индивидуальный предприниматель Беляков Кирилл Олегович',
  unp: '193991846',
  address: '220045, Республика Беларусь, г. Минск, ул. Наполеона Орды, д. 11, кв. 58',
  iban: 'BY88ALFA30132G19399184600000',
  bankName: 'ЗАО «Альфа-Банк»',
  bic: 'ALFABY2X',
  copyLine:
    'ИП Беляков Кирилл Олегович, УНП 193991846, 220045, Республика Беларусь, г. Минск, ул. Наполеона Орды, д. 11, кв. 58, р/с BY88ALFA30132G19399184600000 в ЗАО «Альфа-Банк», БИК ALFABY2X',
} as const;

export interface AdminDocumentData {
  docType: 'act' | 'invoice';
  invoiceNumber: string;
  clientName: string;
  unp: string;
  legalAddress?: string;
  bankIban?: string;
  bankBic?: string;
  bankName?: string;
  signatoryName?: string;
  dateStr: string;
  dueDateStr?: string;
  periodLabel: string;
  minutes: number;
  ratePerMinute?: number;
  minutesAmountByn?: number;
  subscriptionFeeByn?: number;
  amountByn: number;
}

export function buildAdminDocumentHtml(act: AdminDocumentData): string {
  const esc = (val: string) =>
    String(val || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const safeClientName = esc(act.clientName);
  const safeUnp = esc(act.unp);
  const safeLegalAddress = esc(act.legalAddress || '');
  const safeBankIban = esc(act.bankIban || '');
  const safeBankBic = esc(act.bankBic || '');
  const safeBankName = esc(act.bankName || '');
  const safeSignatory = esc(act.signatoryName || '');
  const safeInvoice = esc(act.invoiceNumber);
  const safeDate = esc(act.dateStr);
  const safeDueDate = esc(act.dueDateStr || 'в течение 7 календарных дней');
  const safePeriod = esc(act.periodLabel);
  const customerBankDetails = [
    safeBankIban ? `р/с ${safeBankIban}` : '',
    safeBankName,
    safeBankBic ? `БИК ${safeBankBic}` : '',
  ]
    .filter(Boolean)
    .join(', ');

  const rate = act.ratePerMinute ?? 0.65;
  const subFee = act.subscriptionFeeByn ?? 0;
  const minsAmount = act.minutesAmountByn ?? +(act.amountByn - subFee).toFixed(2);
  const hasMinutesRow = act.minutes > 0 || subFee <= 0;
  const rowsHtml = [
    hasMinutesRow
      ? `      <tr>
        <td class="text-center">1</td>
        <td>Услуги доступа к облачному ИИ-перехватчику телефонных вызовов Voxi.by (${safePeriod})</td>
        <td class="text-center">${act.minutes.toFixed(2)}</td>
        <td class="text-center">мин.</td>
        <td class="text-right">${rate.toFixed(2)}</td>
        <td class="text-right"><strong>${minsAmount.toFixed(2)}</strong></td>
      </tr>`
      : '',
    subFee > 0
      ? `      <tr>
        <td class="text-center">${hasMinutesRow ? 2 : 1}</td>
        <td>Абонентское обслуживание платформы Voxi.by (${safePeriod})</td>
        <td class="text-center">1</td>
        <td class="text-center">мес.</td>
        <td class="text-right">${subFee.toFixed(2)}</td>
        <td class="text-right"><strong>${subFee.toFixed(2)}</strong></td>
      </tr>`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  const ex = VOXI_EXECUTOR_DETAILS;

  if (act.docType === 'invoice') {
    return `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="utf-8">
<title>Счёт на оплату № ${safeInvoice}</title>
<style>
  body { font-family: Arial, "Helvetica Neue", sans-serif; font-size: 10pt; line-height: 1.45; color: #111; margin: 28px; }
  h1 { font-size: 13.5pt; margin: 0 0 6px 0; text-align: center; text-transform: uppercase; }
  .sub { text-align: center; font-size: 9.5pt; color: #444; margin-bottom: 16px; }
  .box { border: 1px solid #333; padding: 10px 12px; margin-bottom: 14px; font-size: 9.5pt; }
  .box-title { font-weight: bold; text-transform: uppercase; font-size: 9pt; margin-bottom: 6px; color: #222; }
  table.act-table { width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 9.5pt; }
  table.act-table th, table.act-table td { border: 1px solid #333; padding: 6px 8px; }
  table.act-table th { background: #f2f2f2; text-align: center; }
  .text-right { text-align: right; }
  .text-center { text-align: center; }
  .mono { font-family: "Courier New", monospace; font-weight: bold; }
  .signs { width: 100%; margin-top: 28px; border-collapse: collapse; }
  .signs td { width: 50%; vertical-align: top; padding-right: 16px; font-size: 9.5pt; }
  @media print { body { margin: 10mm; } }
</style>
</head>
<body>
  <h1>СЧЁТ-ФАКТУРА НА ОПЛАТУ № ${safeInvoice}</h1>
  <div class="sub">г. Минск • Дата выставления: ${safeDate} г. • Срок оплаты: ${safeDueDate}</div>

  <div class="box">
    <div class="box-title">Получатель платежа (Исполнитель):</div>
    <div><strong>${ex.fullName}</strong></div>
    <div>УНП: <span class="mono">${ex.unp}</span> • Адрес: ${ex.address}</div>
    <div>Р/с (IBAN): <span class="mono">${ex.iban}</span> в ${ex.bankName}, БИК <span class="mono">${ex.bic}</span></div>
  </div>

  <div class="box">
    <div class="box-title">Плательщик (Заказчик):</div>
    <div><strong>${safeClientName}</strong>${safeUnp ? `, УНП <span class="mono">${safeUnp}</span>` : ''}</div>
    ${safeLegalAddress ? `<div>Юридический адрес: ${safeLegalAddress}</div>` : ''}
    ${customerBankDetails ? `<div>Банковские реквизиты: ${customerBankDetails}</div>` : ''}
    ${safeSignatory ? `<div>Представитель: ${safeSignatory}</div>` : ''}
    <div><strong>Основание:</strong> Публичный договор (оферта) возмездного оказания услуг Voxi.by (${safePeriod}).</div>
  </div>

  <table class="act-table">
    <thead>
      <tr>
        <th style="width: 6%;">№</th>
        <th>Наименование услуг</th>
        <th style="width: 12%;">Кол-во</th>
        <th style="width: 8%;">Ед.</th>
        <th style="width: 15%;">Тариф (BYN)</th>
        <th style="width: 16%;">Сумма (BYN)</th>
      </tr>
    </thead>
    <tbody>
${rowsHtml}
    </tbody>
  </table>

  <p class="text-right"><strong>Итого к оплате: ${act.amountByn.toFixed(2)} BYN (Без НДС согласно НК РБ).</strong></p>
  <p style="font-size: 9pt; color: #333;">Назначение платежа: «Оплата услуг доступа к платформе Voxi.by по счёту № ${safeInvoice} (${safePeriod}), без НДС». После оплаты первичный учётный документ (Акт) составляется единолично в соответствии с постановлением Минфина РБ от 12.02.2018 № 13.</p>

  <table class="signs">
    <tr>
      <td>
        <strong>ИСПОЛНИТЕЛЬ:</strong><br>
        ${ex.shortName}<br>
        УНП ${ex.unp}<br>
        Р/с ${ex.iban}, БИК ${ex.bic}
      </td>
      <td>
        <strong>ЗАКАЗЧИК:</strong><br>
        ${safeClientName}<br>
        ${safeUnp ? `УНП ${safeUnp}` : 'УНП: _______________'}${safeSignatory ? `<br>${safeSignatory}` : ''}
      </td>
    </tr>
  </table>
</body>
</html>`;
  }

  return `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="utf-8">
<title>Акт сдачи-приёмки оказанных услуг по счёту ${safeInvoice}</title>
<style>
  body { font-family: Arial, "Helvetica Neue", sans-serif; font-size: 10pt; line-height: 1.4; color: #111; margin: 30px; }
  h1 { font-size: 13pt; margin: 0 0 10px 0; text-align: center; text-transform: uppercase; }
  .sub { text-align: center; font-size: 9.5pt; color: #444; margin-bottom: 18px; }
  .meta { margin-bottom: 14px; font-size: 10pt; }
  table.act-table { width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 9.5pt; }
  table.act-table th, table.act-table td { border: 1px solid #333; padding: 6px 8px; }
  table.act-table th { background: #f2f2f2; text-align: center; }
  .text-right { text-align: right; }
  .text-center { text-align: center; }
  .signs { width: 100%; margin-top: 32px; border-collapse: collapse; }
  .signs td { width: 50%; vertical-align: top; padding-right: 16px; font-size: 9.5pt; }
  @media print { body { margin: 10mm; } }
</style>
</head>
<body>
  <h1>АКТ сдачи-приёмки оказанных услуг № ${safeInvoice}</h1>
  <div class="sub">г. Минск • Дата составления: ${safeDate} г.</div>

  <div class="meta">
    <p><strong>Исполнитель:</strong> ${ex.fullName}, УНП ${ex.unp}, ${ex.address}, р/с (IBAN) ${ex.iban} в ${ex.bankName}, БИК ${ex.bic}.</p>
    <p><strong>Заказчик:</strong> ${safeClientName}${safeUnp ? `, УНП ${safeUnp}` : ''}${safeLegalAddress ? `, ${safeLegalAddress}` : ''}${customerBankDetails ? `, ${customerBankDetails}` : ''}.</p>
    <p><strong>Основание:</strong> Публичный договор (оферта) возмездного оказания услуг Voxi.by (${safePeriod}), счёт № ${safeInvoice}.</p>
  </div>

  <table class="act-table">
    <thead>
      <tr>
        <th style="width: 6%;">№</th>
        <th>Наименование оказанных услуг</th>
        <th style="width: 12%;">Кол-во</th>
        <th style="width: 8%;">Ед.</th>
        <th style="width: 15%;">Цена (BYN)</th>
        <th style="width: 16%;">Сумма (BYN)</th>
      </tr>
    </thead>
    <tbody>
${rowsHtml}
    </tbody>
  </table>

  <p class="text-right"><strong>Итого оказано услуг на сумму: ${act.amountByn.toFixed(2)} BYN (Без НДС согласно НК РБ).</strong></p>
  <p style="font-size: 9pt; color: #333;">Первичный учётный документ составлен единолично в соответствии с постановлением Министерства финансов Республики Беларусь от 12.02.2018 № 13.</p>

  <table class="signs">
    <tr>
      <td>
        <strong>ИСПОЛНИТЕЛЬ:</strong><br>
        ${ex.shortName}<br>
        УНП ${ex.unp}<br>
        Р/с ${ex.iban}<br>
        ${ex.bankName}, БИК ${ex.bic}
      </td>
      <td>
        <strong>ЗАКАЗЧИК:</strong><br>
        ${safeClientName}<br>
        ${safeUnp ? `УНП ${safeUnp}` : 'УНП: _______________'}${safeLegalAddress ? `<br>${safeLegalAddress}` : ''}${customerBankDetails ? `<br>${customerBankDetails}` : ''}${safeSignatory ? `<br>Подписант: ${safeSignatory}` : ''}
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function downloadAdminDocument(act: AdminDocumentData): string {
  const html = buildAdminDocumentHtml(act);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeFile = act.invoiceNumber.replace(/[^a-zA-Z0-9_-]/g, '_');
  const prefix = act.docType === 'invoice' ? 'Schet_Voxi_' : 'Act_Voxi_';
  a.href = url;
  a.download = `${prefix}${safeFile}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return act.docType === 'invoice'
    ? `Счёт на оплату ${act.invoiceNumber} скачан (.html)`
    : `Акт выполненных работ ${act.invoiceNumber} скачан (.html)`;
}

export function printAdminDocument(act: AdminDocumentData): void {
  const html = buildAdminDocumentHtml(act);
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);
  const doc = iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    document.body.removeChild(iframe);
    downloadAdminDocument(act);
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();
  iframe.contentWindow.focus();
  window.setTimeout(() => {
    try {
      iframe.contentWindow?.print();
    } finally {
      window.setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 1500);
    }
  }, 150);
}

interface AdminDocumentModalProps {
  data: AdminDocumentData;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export const AdminDocumentModal: React.FC<AdminDocumentModalProps> = ({
  data,
  onClose,
  onNotify,
}) => {
  const ex = VOXI_EXECUTOR_DETAILS;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Акт сдачи-приёмки оказанных услуг"
      className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="bg-white text-black rounded-[22px] max-w-2xl w-full shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-black/[0.08] flex items-center justify-between gap-3">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
              {data.docType === 'invoice'
                ? 'СЧЁТ НА БЕЗНАЛИЧНУЮ ОПЛАТУ (Р/С РБ)'
                : 'ПЕРВИЧНЫЙ УЧЁТНЫЙ ДОКУМЕНТ · МИНФИН РБ № 13'}
            </div>
            <h3 className="font-bold text-black text-base mt-0.5">
              {data.docType === 'invoice'
                ? `Счёт-фактура на оплату № ${data.invoiceNumber}`
                : `Акт сдачи-приёмки оказанных услуг № ${data.invoiceNumber}`}
            </h3>
          </div>
          <button
            type="button"
            aria-label="Закрыть документ"
            onClick={onClose}
            className="text-zinc-500 hover:text-black cursor-pointer p-1.5"
          >
            ✕
          </button>
        </div>

        <div className="p-6 space-y-4 text-xs text-zinc-900 leading-relaxed max-h-[65vh] overflow-y-auto">
          <div className="text-center border-b border-zinc-200 pb-3">
            <div className="font-bold uppercase text-sm">
              {data.docType === 'invoice'
                ? `СЧЁТ-ФАКТУРА НА ОПЛАТУ № ${data.invoiceNumber}`
                : `АКТ сдачи-приёмки оказанных услуг № ${data.invoiceNumber}`}
            </div>
            <div className="text-zinc-500 mt-0.5">
              г. Минск • Дата: {data.dateStr} г.
              {data.docType === 'invoice' && data.dueDateStr
                ? ` • Срок оплаты: ${data.dueDateStr}`
                : ''}
            </div>
          </div>

          <div className="space-y-1.5">
            <p>
              <strong>Исполнитель:</strong> {ex.fullName}, УНП {ex.unp}, {ex.address}, р/с (IBAN){' '}
              <span className="font-mono font-semibold">{ex.iban}</span> в {ex.bankName}, БИК{' '}
              <span className="font-mono font-semibold">{ex.bic}</span>.
            </p>
            <p>
              <strong>Заказчик:</strong> {data.clientName}
              {data.unp ? `, УНП ${data.unp}` : ''}
              {data.legalAddress ? `, ${data.legalAddress}` : ''}
              {data.bankIban ? `, р/с ${data.bankIban}` : ''}
              {data.bankName ? `, ${data.bankName}` : ''}
              {data.bankBic ? `, БИК ${data.bankBic}` : ''}.
              {data.signatoryName ? ` (${data.signatoryName})` : ''}
            </p>
            <p>
              <strong>Основание:</strong> Публичный договор (оферта) возмездного оказания услуг Voxi.by ({data.periodLabel}).
            </p>
          </div>

          <div className="rounded-xl border border-zinc-300 overflow-hidden">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-zinc-100 border-b border-zinc-300">
                <tr>
                  <th className="p-2.5 font-semibold">Наименование услуги</th>
                  <th className="p-2.5 text-right font-semibold">Минуты</th>
                  <th className="p-2.5 text-right font-semibold">Тариф</th>
                  <th className="p-2.5 text-right font-semibold">Сумма (BYN)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {(data.minutes > 0 || !(data.subscriptionFeeByn && data.subscriptionFeeByn > 0)) && (
                  <tr>
                    <td className="p-2.5">
                      Услуги доступа к облачному ИИ-перехватчику телефонных вызовов Voxi.by ({data.periodLabel})
                    </td>
                    <td className="p-2.5 text-right font-mono">{data.minutes.toFixed(2)} мин</td>
                    <td className="p-2.5 text-right font-mono">{(data.ratePerMinute ?? 0.65).toFixed(2)}</td>
                    <td className="p-2.5 text-right font-mono font-bold">
                      {(
                        data.minutesAmountByn ??
                        +(data.amountByn - (data.subscriptionFeeByn ?? 0)).toFixed(2)
                      ).toFixed(2)}
                    </td>
                  </tr>
                )}
                {data.subscriptionFeeByn && data.subscriptionFeeByn > 0 ? (
                  <tr>
                    <td className="p-2.5">
                      Абонентское обслуживание платформы Voxi.by ({data.periodLabel})
                    </td>
                    <td className="p-2.5 text-right font-mono">1 мес</td>
                    <td className="p-2.5 text-right font-mono">{data.subscriptionFeeByn.toFixed(2)}</td>
                    <td className="p-2.5 text-right font-mono font-bold">
                      {data.subscriptionFeeByn.toFixed(2)}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>

          <div className="text-right font-bold text-sm">
            {data.docType === 'invoice'
              ? `Итого к оплате: ${data.amountByn.toFixed(2)} BYN (Без НДС согласно НК РБ)`
              : `Итого оказано услуг: ${data.amountByn.toFixed(2)} BYN (Без НДС согласно НК РБ)`}
          </div>

          <p className="text-[11px] text-zinc-600 bg-zinc-100 p-3 rounded-xl">
            {data.docType === 'invoice'
              ? `Назначение платежа: «Оплата услуг доступа к платформе Voxi.by по счёту № ${data.invoiceNumber} (${data.periodLabel}), без НДС».`
              : 'Первичный учётный документ составлен единолично в соответствии с постановлением Министерства финансов Республики Беларусь от 12.02.2018 № 13.'}
          </p>
        </div>

        <div className="px-6 py-4 border-t border-zinc-200 bg-zinc-50 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onNotify(downloadAdminDocument(data))}
            className="px-4 py-2 rounded-full bg-white hover:bg-zinc-200 border border-zinc-300 text-black text-xs font-semibold cursor-pointer"
          >
            {data.docType === 'invoice' ? 'Скачать счёт (.html)' : 'Скачать акт (.html)'}
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => printAdminDocument(data)}
              className="px-5 py-2 rounded-full bg-[#0A0A0A] hover:bg-[#262626] text-white text-xs font-semibold cursor-pointer"
            >
              Печать / Сохранить PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-full bg-white border border-zinc-300 text-zinc-600 hover:text-black text-xs font-medium cursor-pointer"
            >
              Закрыть
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
