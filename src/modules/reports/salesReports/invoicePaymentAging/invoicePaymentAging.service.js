import { labels } from "../../../../labels/index.js";
import { money } from "../../../../utils/number.js";
import { InvoicePaymentAgingRepository } from "./invoicePaymentAging.repository.js";

const repo = new InvoicePaymentAgingRepository();

/** Merge the entries of every ref an invoice is known by (de-duplicated by entry id). */
const entriesFor = (refs, source) => {
  const merged = new Map();
  for (const ref of refs) {
    const bucket = source.get(ref);
    if (!bucket) continue;
    for (const [id, entry] of bucket) {
      if (!merged.has(id)) merged.set(id, entry);
    }
  }
  return [...merged.values()];
};

const uniqueJoined = (values) => [...new Set(values.filter(Boolean))].join(", ");

const emptyTotals = () => ({
  totalAmount: 0,
  voucherPayment: 0,
  agingRemaining: 0,
  chqAmount: 0,
  balanceAfterPayment: 0,
});

/** Drop rows where Aging Remaining is zero (keep abs(aging) > 1). */
const hasAgingRemaining = (row) =>
  Math.abs(Number(row.agingRemaining || 0)) > 1;

export const invoicePaymentAgingService = async (body = {}) => {
  const { startDate, endDate, stores } = body;

  const meta = {
    companyName: "Pearl Dynamics",
    reportTitle: labels.invoicePaymentAging || "Invoice Payment Aging",
    generatedAt: new Date().toISOString(),
    startDate,
    endDate,
    stores: stores || [],
  };

  const [sales, distributors, openings] = await Promise.all([
    repo.findSalesInvoices({ startDate, endDate, stores }),
    repo.findDistributorInvoices({ startDate, endDate, stores }),
    repo.findOpeningInvoices({ startDate, endDate, stores }),
  ]);
  const invoices = [...openings, ...sales, ...distributors];

  if (!invoices.length) {
    return {
      hasData: false,
      meta,
      rows: [],
      totals: emptyTotals(),
      summary: { invoices: 0, agingRemaining: 0 },
    };
  }

  const refs = [...new Set(invoices.flatMap((invoice) => invoice.refs))];
  const [payments, cheques, clients] = await Promise.all([
    repo.findPayments(refs),
    repo.findUnusedCheques(refs),
    repo.findClients(invoices),
  ]);

  const built = invoices
    .sort(
      (a, b) =>
        String(a.date).localeCompare(String(b.date)) ||
        String(a.invoice).localeCompare(String(b.invoice)),
    )
    .map((invoice) => {
      const paid = entriesFor(invoice.refs, payments).sort(
        (a, b) => a.at - b.at || a.voucher.localeCompare(b.voucher),
      );
      const unusedCheques = entriesFor(invoice.refs, cheques);
      const client = clients.get(String(invoice.clientId)) || {};

      const voucherPayment = money(
        paid.reduce((sum, entry) => sum + entry.payment, 0),
      );
      const chqAmount = money(
        unusedCheques.reduce((sum, entry) => sum + entry.amount, 0),
      );
      const invoiceRemaining = invoice.remainingMissing
        ? money(invoice.totalAmount - (invoice.totalAmount - invoice.agingRemaining) - chqAmount)
        : money(invoice.agingRemaining);

      return {
        type: invoice.type,
        date: invoice.date,
        invoice: invoice.invoice,
        invoiceRef: invoice.salesFlowRef,
        clientCode: client.code || "",
        clientName: client.name || "",
        totalAmount: money(invoice.totalAmount),
        voucherPayment,
        voucherNumbers: uniqueJoined(paid.map((entry) => entry.voucher)),
        // Uncleared cheques already reduced the invoice, so they are added back.
        agingRemaining: money(invoiceRemaining + chqAmount),
        chqNumbers: uniqueJoined([
          ...paid.map((entry) => entry.chequeNo),
          ...unusedCheques.map((entry) => entry.number),
        ]),
        chqAmount,
        balanceAfterPayment: money(invoice.totalAmount - voucherPayment),
      };
    })
    .filter(hasAgingRemaining);

  const rows = built.map((row, index) => ({ ...row, index: index + 1 }));

  const totals = emptyTotals();
  for (const row of rows) {
    for (const key of Object.keys(totals)) {
      totals[key] = money(totals[key] + row[key]);
    }
  }

  return {
    hasData: rows.length > 0,
    meta,
    rows,
    totals,
    summary: {
      invoices: rows.length,
      agingRemaining: totals.agingRemaining,
    },
  };
};
