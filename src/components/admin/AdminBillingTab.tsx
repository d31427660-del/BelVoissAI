import React, { useState } from 'react';
import { CopyIcon, DocumentTextIcon } from '@solar-icons/react/bold-duotone';
import { PlatformMonthlyInvoice, PlatformTransaction } from '../../lib/adminData';

interface AdminBillingTabProps {
  monthlyInvoices: PlatformMonthlyInvoice[];
  transactions: PlatformTransaction[];
  onRequestCloseMonth: () => void;
  onOpenInvoiceDocument: (inv: PlatformMonthlyInvoice, docType: 'act' | 'invoice') => void;
  onCopyInvoicePayUrl: (inv: PlatformMonthlyInvoice) => void;
  onRequestAdjustInvoice: (inv: PlatformMonthlyInvoice) => void;
  onRequestMarkInvoicePaid: (inv: PlatformMonthlyInvoice) => void;
  onOpenTransactionAct: (tx: PlatformTransaction) => void;
}

export const AdminBillingTab: React.FC<AdminBillingTabProps> = ({
  monthlyInvoices,
  transactions,
  onRequestCloseMonth,
  onOpenInvoiceDocument,
  onCopyInvoicePayUrl,
  onRequestAdjustInvoice,
  onRequestMarkInvoicePaid,
  onOpenTransactionAct,
}) => {
  const [billingFilter, setBillingFilter] = useState<'all' | 'unpaid' | 'overdue' | 'paid'>('all');

  const visibleInvoices = monthlyInvoices.filter((inv) => {
    if (billingFilter === 'unpaid') return inv.status !== 'paid';
    if (billingFilter === 'overdue') return inv.status === 'overdue';
    if (billingFilter === 'paid') return inv.status === 'paid';
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-[22px] font-bold tracking-[-0.025em] text-[#14141A]">
            Ежемесячные счета (Постоплата) и Акты РБ
          </h2>
          <p className="text-xs text-[#6B7280] mt-0.5">
            Закрытие 1-го числа в 00:05 + SMS со ссылкой оплаты • 7 дней на оплату • Авто-пауза при превышении лимита
          </p>
        </div>
        <button
          type="button"
          onClick={onRequestCloseMonth}
          className="px-4 py-2.5 rounded-full bg-[#14141A] hover:bg-[#2F44FF] text-white font-semibold text-xs transition-colors cursor-pointer self-start sm:self-auto shrink-0"
        >
          Закрыть прошлый месяц / Проверить просрочку
        </button>
      </div>

      <div className="bg-white border border-[#E6E8F0] rounded-[22px] overflow-hidden shadow-[0_10px_28px_-20px_rgba(20,20,26,0.14)]">
        <div className="px-5 py-3.5 border-b border-[#ECEEF5] flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[11.5px] font-bold text-[#14141A] uppercase tracking-[0.06em]">
            Счета по месяцам ({monthlyInvoices.length})
          </h3>
          <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-full bg-[#F7F8FC] border border-[#E6E8F0]">
            {[
              { id: 'all' as const, label: `Все (${monthlyInvoices.length})` },
              {
                id: 'unpaid' as const,
                label: `К оплате (${monthlyInvoices.filter((i) => i.status !== 'paid').length})`,
              },
              {
                id: 'overdue' as const,
                label: `Просрочка (${monthlyInvoices.filter((i) => i.status === 'overdue').length})`,
              },
              {
                id: 'paid' as const,
                label: `Оплачены (${monthlyInvoices.filter((i) => i.status === 'paid').length})`,
              },
            ].map((bf) => (
              <button
                key={bf.id}
                type="button"
                onClick={() => setBillingFilter(bf.id)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                  billingFilter === bf.id
                    ? 'bg-[#2F44FF] text-white'
                    : 'text-[#6B7280] hover:text-[#14141A]'
                }`}
              >
                {bf.label}
              </button>
            ))}
          </div>
        </div>
        <div className="overflow-x-auto voxi-scroll" role="region" tabIndex={0} aria-label="Таблица данных, прокручивается по горизонтали">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F7F8FC] text-[#6B7280] font-semibold border-b border-[#E6E8F0] uppercase tracking-[0.05em] text-[10px]">
              <tr>
                <th className="px-3 py-3">Клиент / Счёт</th>
                <th className="px-3 py-3">Период</th>
                <th className="px-3 py-3">Минуты × Тариф</th>
                <th className="px-3 py-3">К оплате</th>
                <th className="px-3 py-3">Срок</th>
                <th className="px-3 py-3">Статус</th>
                <th className="px-3 py-3 text-right">Действия</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEEF5]">
              {visibleInvoices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-[#717684]">
                    Счетов по выбранному фильтру пока нет
                  </td>
                </tr>
              ) : (
                visibleInvoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-[#F7F8FC]/80 transition-colors">
                    <td className="px-3 py-3 max-w-[190px]">
                      <div className="font-semibold text-[#14141A] truncate" title={inv.companyName}>
                        {inv.companyName}
                      </div>
                      <div className="text-[11px] text-[#6B7280] font-mono truncate">{inv.invoiceNumber}</div>
                    </td>
                    <td className="px-3 py-3 font-mono text-[#14141A] whitespace-nowrap">{inv.periodYm}</td>
                    <td className="px-3 py-3 text-[#525866] font-mono text-[11px] whitespace-nowrap">
                      <div>
                        {inv.billableMinutes.toFixed(1)} мин × {(inv.ratePerMinute || 0.65).toFixed(2)} BYN
                      </div>
                      {inv.subscriptionFeeByn > 0 && (
                        <div className="text-[10px] text-[#717684] font-sans">
                          + абонплата {inv.subscriptionFeeByn.toFixed(2)} BYN
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 font-bold text-[#14141A] font-mono tabular-nums whitespace-nowrap">
                      {inv.remainingDueByn.toFixed(2)} BYN
                    </td>
                    <td className="px-3 py-3 text-[#6B7280] text-[11px] whitespace-nowrap">
                      {inv.dueDate || 'Конец месяца'}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10.5px] font-semibold ${
                          inv.status === 'paid'
                            ? 'bg-[#E7F8EE] text-[#16804A]'
                            : inv.status === 'overdue'
                            ? 'bg-rose-50 text-rose-700'
                            : inv.status === 'issued'
                            ? 'bg-[#FEF3DC] text-[#B26A00]'
                            : 'bg-[#EEF0FF] text-[#2F44FF]'
                        }`}
                      >
                        {inv.status === 'paid' && 'Оплачен'}
                        {inv.status === 'overdue' && 'Просрочен'}
                        {inv.status === 'issued' && 'Выставлен'}
                        {inv.status === 'open' && 'Открыт'}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex flex-wrap items-center gap-1.5 justify-end">
                        {inv.totalAmountByn > 0 && inv.status !== 'paid' && (
                          <button
                            type="button"
                            onClick={() => onOpenInvoiceDocument(inv, 'invoice')}
                            className="px-2.5 py-1.5 rounded-full bg-[#F4F5FA] hover:bg-[#E6E8F0] text-[#14141A] text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer inline-flex items-center gap-1"
                            title="Открыть печатный счёт-фактуру для оплаты по безналу (р/с)"
                          >
                            <DocumentTextIcon size={13} />
                            <span>Счёт (р/с)</span>
                          </button>
                        )}
                        {inv.payUrl && inv.status !== 'paid' && (
                          <button
                            type="button"
                            onClick={() => onCopyInvoicePayUrl(inv)}
                            className="px-2.5 py-1.5 rounded-full bg-[#E7F8EE] hover:bg-[#d5f3e2] text-[#16804A] text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer inline-flex items-center gap-1"
                            title="Скопировать 1-click ссылку оплаты ЕРИП / картой для отправки клиенту"
                          >
                            <CopyIcon size={12} />
                            <span>Ссылка оплаты</span>
                          </button>
                        )}
                        {inv.totalAmountByn > 0 && (
                          <button
                            type="button"
                            onClick={() => onOpenInvoiceDocument(inv, 'act')}
                            className="px-2.5 py-1.5 rounded-full bg-[#EEF0FF] hover:bg-[#dfe3ff] text-[#2F44FF] text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer inline-flex items-center gap-1"
                          >
                            <DocumentTextIcon size={13} />
                            <span>Акт № 13</span>
                          </button>
                        )}
                        {inv.status !== 'paid' && (
                          <>
                            <button
                              type="button"
                              onClick={() => onRequestAdjustInvoice(inv)}
                              className="px-2.5 py-1.5 rounded-full bg-[#FEF3DC] hover:bg-[#fde8be] text-[#B26A00] text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer"
                              title="Скорректировать платные минуты в счёте (напр., списать тестовые звонки)"
                            >
                              Коррект.
                            </button>
                            <button
                              type="button"
                              onClick={() => onRequestMarkInvoicePaid(inv)}
                              className="px-2.5 py-1.5 rounded-full bg-[#14141A] hover:bg-[#16804A] text-white text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer"
                            >
                              Оплачен
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Transactions & Completion Acts */}
      <div className="bg-white border border-[#E6E8F0] rounded-[22px] overflow-hidden shadow-[0_10px_28px_-20px_rgba(20,20,26,0.14)]">
        <div className="px-5 py-3.5 border-b border-[#ECEEF5]">
          <h3 className="text-[11.5px] font-bold text-[#14141A] uppercase tracking-[0.06em]">
            Транзакции и первичные акты ({transactions.length})
          </h3>
        </div>
        <div className="overflow-x-auto voxi-scroll" role="region" tabIndex={0} aria-label="Таблица данных, прокручивается по горизонтали">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F7F8FC] text-[#6B7280] font-semibold border-b border-[#E6E8F0] uppercase tracking-[0.05em] text-[10px]">
              <tr>
                <th className="px-3 py-3">Клиент / УНП</th>
                <th className="px-3 py-3">Сумма</th>
                <th className="px-3 py-3">Способ</th>
                <th className="px-3 py-3">Счёт</th>
                <th className="px-3 py-3">Дата</th>
                <th className="px-3 py-3 text-right">Акт (Минфин № 13)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEEF5]">
              {transactions.map((tx) => (
                <tr key={tx.id} className="hover:bg-[#F7F8FC]/80 transition-colors">
                  <td className="px-3 py-3 max-w-[200px]">
                    <div className="font-semibold text-[#14141A] truncate" title={tx.clientName}>
                      {tx.clientName}
                    </div>
                    <div className="text-[11px] text-[#6B7280] font-mono">УНП: {tx.unp}</div>
                  </td>
                  <td className="px-3 py-3 font-bold text-[#16804A] font-mono tabular-nums whitespace-nowrap">
                    +{tx.amountByn.toFixed(2)} BYN
                  </td>
                  <td className="px-3 py-3 text-[#525866] whitespace-nowrap">
                    {tx.paymentMethod === 'bepaid_card' && 'Карта (bePaid)'}
                    {tx.paymentMethod === 'erip' && 'ЕРИП (Расчет)'}
                    {tx.paymentMethod === 'bank_transfer_act' && 'Безнал (р/с)'}
                  </td>
                  <td className="px-3 py-3 font-mono text-[#6B7280] text-[11px] whitespace-nowrap">
                    {tx.invoiceNumber}
                  </td>
                  <td className="px-3 py-3 text-[#6B7280] text-[11px] whitespace-nowrap">{tx.createdAt}</td>
                  <td className="px-3 py-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onOpenTransactionAct(tx)}
                      className="px-2.5 py-1.5 rounded-full bg-[#EEF0FF] hover:bg-[#dfe3ff] text-[#2F44FF] text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer inline-flex items-center gap-1.5 ml-auto"
                    >
                      <DocumentTextIcon size={14} />
                      <span>Акт (HTML/PDF)</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
