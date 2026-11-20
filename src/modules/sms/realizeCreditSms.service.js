import mongoose from "mongoose";
import { enqueueRealizeCreditSmsJobs } from "../../jobs/enqueueRealizeCreditSms.js";
import { Customer } from "../setups/customerSetups/customer/customer.model.js";
import { OrderBooker } from "../setups/customerSetups/orderBooker/orderBooker.model.js";
import { SalesInvoice } from "../transactions/saleInvoice/salesInvoice.model.js";
import { money } from "../../utils/number.js";
import { idOf, objectIdIn } from "../../utils/objectId.js";
import { formatSmsPhone } from "../../utils/formatSmsPhone.js";

const toAmount = (value) => {
  const n = Number(String(value ?? "0").replace(/,/g, "").trim());
  return Number.isFinite(n) ? n : 0;
};

const firstPresentAmount = (row, keys) => {
  for (const key of keys) {
    const value = row?.[key];
    if (value == null || value === "") continue;
    return toAmount(value);
  }
  return null;
};

/** Prefer RemainingAmount. Excel often has no TotalAmount column. */
const invoiceBaseAmount = (row) => {
  const remaining = firstPresentAmount(row, [
    "RemainingAmount",
    "remainingAmount",
  ]);
  if (remaining != null) return remaining;
  const fallback = firstPresentAmount(row, [
    "TotalAmount",
    "totalAmount",
    "Total",
    "Amount",
    "InvoiceAmount",
  ]);
  return fallback ?? 0;
};

/** Cheque is pending, so it is not a direct reduction of remaining credit. */
const creditAfterPayment = (row) => {
  const base = invoiceBaseAmount(row);
  const cash = toAmount(row.CashAmount ?? row.cashAmount);
  const shortage = toAmount(row.shortage ?? row.Shortage);
  return money(base - cash - shortage);
};

const cents = (value) => Math.round(money(value) * 100);

const jobKeyFor = (salesFlowRef, cash, chq, shortage, credit) => {
  const safeRef = String(salesFlowRef)
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .slice(0, 80);
  return `realize-credit-${safeRef}-${cents(cash)}-${cents(chq)}-${cents(shortage)}-${cents(credit)}`;
};

const refIn = (values) => mongoose.trusted({ $in: values });

/**
 * Filter realize rows and enqueue customer credit SMS.
 * Recipient is always Customer.phone. OrderBooker.isMessage is only a gate.
 */
export const enqueueRealizeCreditSmsService = async (body = {}) => {
  if (String(process.env.SMS_ENABLED || "") !== "true") {
    return {
      skipped: true,
      reason: "SMS_ENABLED is not true",
      enqueued: 0,
      candidates: 0,
      eligible: 0,
    };
  }

  const rows = Array.isArray(body?.rows) ? body.rows : [];
  if (!rows.length) {
    return {
      enqueued: 0,
      candidates: 0,
      eligible: 0,
      reason: "no rows",
    };
  }

  const candidates = rows
    .map((row) => {
      const cashAmount = toAmount(row.CashAmount ?? row.cashAmount);
      const chqAmount = toAmount(row.ChqAmount ?? row.chqAmount);
      const shortage = toAmount(row.shortage ?? row.Shortage);
      const creditAmount = creditAfterPayment(row);
      const invoiceTotalFromRow =
        firstPresentAmount(row, [
          "TotalAmount",
          "totalAmount",
          "Total",
          "Amount",
          "InvoiceAmount",
        ]) ?? 0;
      const SalesFlowRef = String(
        row.SalesFlowRef || row.invoice || "",
      ).trim();
      const clientSalesFlow = String(
        row.ClientSalesFlow || row.Client || "",
      ).trim();
      return {
        creditAmount,
        cashAmount,
        chqAmount,
        shortage,
        invoiceTotalFromRow,
        SalesFlowRef,
        clientSalesFlow,
      };
    })
    .filter((row) => row.creditAmount > 1 && row.SalesFlowRef);

  if (!candidates.length) {
    return {
      enqueued: 0,
      candidates: 0,
      eligible: 0,
      reason: "no rows with creditAmount > 1",
    };
  }

  const invoiceRefs = [...new Set(candidates.map((row) => row.SalesFlowRef))];
  const invoices = await SalesInvoice.find({
    $or: [
      { SalesFlowRef: refIn(invoiceRefs) },
      { SalesInvoice: refIn(invoiceRefs) },
    ],
  })
    .select("SalesFlowRef SalesInvoice OrderBooker Client TotalAmount")
    .lean();

  const invoiceByRef = new Map();
  for (const invoice of invoices) {
    if (invoice.SalesFlowRef) {
      invoiceByRef.set(String(invoice.SalesFlowRef), invoice);
    }
    if (invoice.SalesInvoice) {
      invoiceByRef.set(String(invoice.SalesInvoice), invoice);
    }
  }

  const bookerIdFilter = objectIdIn(
    invoices.map((invoice) => invoice.OrderBooker),
  );
  const bookers = bookerIdFilter
    ? await OrderBooker.find({ _id: bookerIdFilter })
        .select("isMessage")
        .lean()
    : [];
  const bookerById = new Map(bookers.map((booker) => [String(booker._id), booker]));

  const clientIdFilter = objectIdIn(invoices.map((invoice) => invoice.Client));
  const clientFlows = [
    ...new Set(candidates.map((row) => row.clientSalesFlow).filter(Boolean)),
  ];
  const clientOr = [];
  if (clientIdFilter) clientOr.push({ _id: clientIdFilter });
  if (clientFlows.length) clientOr.push({ SalesFlowRef: refIn(clientFlows) });

  const clients = clientOr.length
    ? await Customer.find({ $or: clientOr })
        .select("phone CutomerName SalesFlowRef")
        .lean()
    : [];
  const clientById = new Map(clients.map((client) => [String(client._id), client]));
  const clientByFlow = new Map(
    clients
      .filter((client) => client.SalesFlowRef)
      .map((client) => [String(client.SalesFlowRef), client]),
  );

  const jobs = [];
  for (const item of candidates) {
    const invoice = invoiceByRef.get(item.SalesFlowRef);
    if (!invoice?.OrderBooker) continue;

    const booker = bookerById.get(String(invoice.OrderBooker));
    if (booker?.isMessage !== true) continue;

    const client =
      clientById.get(idOf(invoice.Client)) ||
      clientByFlow.get(item.clientSalesFlow);
    const phone = formatSmsPhone(client?.phone);
    if (!phone || !client?._id) continue;

    jobs.push({
      jobKey: jobKeyFor(
        item.SalesFlowRef,
        item.cashAmount,
        item.chqAmount,
        item.shortage,
        item.creditAmount,
      ),
      clientId: String(client._id),
      SalesFlowRef: item.SalesFlowRef,
      SalesInvoice: invoice.SalesInvoice || item.SalesFlowRef,
      customerName: client.CutomerName || item.clientSalesFlow || "Customer",
      invoiceAmount: toAmount(invoice.TotalAmount) || item.invoiceTotalFromRow,
      creditAmount: item.creditAmount,
      recipientType: "customer",
    });
  }

  if (!jobs.length) {
    return {
      enqueued: 0,
      candidates: candidates.length,
      eligible: 0,
      reason: "no eligible customers",
    };
  }

  const result = await enqueueRealizeCreditSmsJobs(jobs);
  return {
    ...result,
    candidates: candidates.length,
    eligible: jobs.length,
  };
};
