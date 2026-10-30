import mongoose from "mongoose";
import { HTTP_STATUS } from "../constants/httpStatus.js";
import { AppError } from "../errors/AppError.js";
import { labels } from "../labels/index.js";
import { DistrbutorInvoice } from "../modules/distributor/saleInvoice/saleInvoice.model.js";
import { InvoiceOpening } from "../modules/setups/openings/invoiceOpening/invoiceOpening.model.js";
import { SalesInvoice } from "../modules/transactions/saleInvoice/salesInvoice.model.js";
import { money } from "./number.js";
import { idOf } from "./objectId.js";

/** Match invoice codes with/without leading zeros (UI may send 3948 or 003948). */
const refVariants = (ref) => {
  const raw = String(ref || "").trim();
  if (!raw) return [];
  const digits = raw.replace(/\D/g, "");
  const values = new Set([raw]);
  if (digits) {
    values.add(digits);
    values.add(digits.replace(/^0+/, "") || "0");
    values.add(digits.padStart(6, "0"));
  }
  return [...values];
};

const knockoffAmountOf = (row) =>
  money(
    row?.amount ??
      row?.Amount ??
      row?.ReceivedAmount ??
      row?.RecivedAmount ??
      row?.knockoffAmount ??
      row?.paidAmount ??
      row?.Credit ??
      row?.Debit ??
      0,
  );

const isAdvanceRef = (value) =>
  String(value || "")
    .trim()
    .toLowerCase() === "advance";

export const invoiceRefOf = (row) => {
  const candidates = [
    row?.inv,
    row?.Ref,
    row?.Slip,
    row?.SalesFlowRef,
    row?.SalesInvoice,
    row?.invoiceRef,
    row?.Invoice,
  ];

  for (const value of candidates) {
    const ref = String(value || "").trim();
    if (ref && !isAdvanceRef(ref)) return ref;
  }
  return "";
};

const toKnockoffRow = (ref, amount, extra = {}) => {
  const cleanRef = String(ref || "").trim();
  const cleanAmount = money(amount);
  if (!cleanRef || cleanAmount <= 0 || isAdvanceRef(cleanRef)) return null;
  return {
    Ref: cleanRef,
    Slip: String(extra.Slip || "").trim(),
    SalesFlowRef: cleanRef,
    SalesInvoice: cleanRef,
    invoiceRef: cleanRef,
    inv: cleanRef,
    amount: cleanAmount,
    Credit: money(extra.Credit),
    Debit: money(extra.Debit),
    store: extra.store || "",
  };
};

/**
 * Customer cheque: table[{ Invoice, Amount }] pehle, warna invoiceArray[{ invoice, Amount }]
 * same invoice amounts merge (ek PaymentDetail / reverse safe)
 */
export const buildKnockoffFromCustomerCheque = (
  table = [],
  invoiceArray = [],
) => {
  const source =
    Array.isArray(table) && table.length
      ? table
      : Array.isArray(invoiceArray)
        ? invoiceArray
        : [];

  const merged = new Map();
  for (const row of source) {
    const ref = String(row?.Invoice || row?.invoice || row?.inv || "").trim();
    const amount = knockoffAmountOf(row);
    if (!ref || amount <= 0 || isAdvanceRef(ref)) continue;
    merged.set(ref, money((merged.get(ref) || 0) + amount));
  }

  const rows = [];
  for (const [ref, amount] of merged.entries()) {
    const built = toKnockoffRow(ref, amount);
    if (built) rows.push(built);
  }
  return rows;
};

/**
 * Payload invoiceData: [{ amount, inv }] — invoice adjust JV
 */
export const buildKnockoffFromInvoiceData = (invoiceData = []) => {
  const rows = [];
  for (const row of invoiceData || []) {
    const built = toKnockoffRow(invoiceRefOf(row), knockoffAmountOf(row), row);
    if (built) rows.push(built);
  }
  return rows;
};

/**
 * VoucharData se knockoff: Ref / Slip (CR / JV normal)
 * amount = Credit (warna Debit)
 */
export const buildKnockoffFromVoucharData = (voucharData = []) => {
  const rows = [];
  for (const line of voucharData || []) {
    const ref = invoiceRefOf(line);
    if (!ref || isAdvanceRef(ref)) continue;

    const credit = money(line.Credit);
    const debit = money(line.Debit);
    const amount = credit > 0 ? credit : debit;
    const built = toKnockoffRow(ref, amount, {
      ...line,
      Credit: credit,
      Debit: debit,
    });
    if (built) rows.push(built);
  }
  return rows;
};

/**
 * Invoice adjust: pehle invoiceData.inv, warna ClientRef2 (Advance nahi)
 */
export const resolveInvoiceAdjustKnockoff = (invoiceData, voucharData) => {
  const fromInvoiceData = buildKnockoffFromInvoiceData(invoiceData);
  if (fromInvoiceData.length) return fromInvoiceData;

  const rows = [];
  for (const line of voucharData || []) {
    const ref = String(line?.ClientRef2 || line?.Ref || line?.Slip || "").trim();
    if (!ref || isAdvanceRef(ref)) continue;

    const credit = money(line.Credit);
    const debit = money(line.Debit);
    const amount = credit > 0 ? credit : debit;
    const built = toKnockoffRow(ref, amount, {
      ...line,
      Credit: credit,
      Debit: debit,
    });
    if (built) rows.push(built);
  }
  return rows;
};

const findSalesInvoice = async (row, session) => {
  const byId = idOf(row.salesInvoiceId || row.invoiceId || row._id);
  if (byId && /^[a-fA-F0-9]{24}$/.test(byId)) {
    return SalesInvoice.findById(byId).session(session ?? null);
  }

  const ref = invoiceRefOf(row);
  if (!ref) return null;
  const refs = refVariants(ref);

  return SalesInvoice.findOne({
    $or: [
      { SalesFlowRef: mongoose.trusted({ $in: refs }) },
      { SalesInvoice: mongoose.trusted({ $in: refs }) },
    ],
  }).session(session ?? null);
};

const findDistributorInvoice = async (row, session) => {
  const byId = idOf(
    row.distributorInvoiceId || row.DistrbutorInvoiceId || row.invoiceId,
  );
  if (byId && /^[a-fA-F0-9]{24}$/.test(byId)) {
    return DistrbutorInvoice.findById(byId).session(session ?? null);
  }

  const ref = invoiceRefOf(row);
  if (!ref) return null;
  const refs = refVariants(ref);

  return DistrbutorInvoice.findOne({
    $or: [
      { DitributorInvoiceCode: mongoose.trusted({ $in: refs }) },
      { DcNumber: mongoose.trusted({ $in: refs }) },
    ],
  }).session(session ?? null);
};

const findOpeningByInvoiceNumber = async (invoiceNumber, session) => {
  if (!invoiceNumber) return null;
  const refs = refVariants(invoiceNumber);
  return InvoiceOpening.findOne({
    softDelete: mongoose.trusted({ $ne: true }),
    "InvoiceData.Invoice": mongoose.trusted({ $in: refs }),
  }).session(session ?? null);
};

const remainingStoredOrBalance = (total, received, stored) => {
  if (stored != null && stored !== "") return money(stored);
  return money(Math.max(money(total) - money(received), 0));
};

const remainingOfSales = (invoice) =>
  remainingStoredOrBalance(
    invoice.TotalAmount,
    invoice.RecivedAmount,
    invoice.RemainingAmount,
  );

const remainingOfDistributor = (invoice) =>
  remainingStoredOrBalance(
    invoice.TotalAmount,
    invoice.RecivedAmount,
    invoice.Remaining,
  );

const remainingOfOpeningLine = (inv) =>
  remainingStoredOrBalance(
    inv.Amount ?? inv.TotalAmount,
    inv.RecivedAmount,
    inv.RemaingAmount ?? inv.RemainingAmount,
  );

const sameRef = (value, ref) =>
  String(value || "").trim() === String(ref || "").trim();

const openingLineOf = (opening, invoiceNumber) => {
  const refs = new Set(refVariants(invoiceNumber));
  const invoiceData = Array.isArray(opening?.InvoiceData)
    ? opening.InvoiceData
    : [];
  return invoiceData.find((inv) => refs.has(String(inv?.Invoice || "").trim()));
};

const pickKnockoffTarget = (candidates, amount, reverse) => {
  if (!candidates.length) return null;
  if (reverse) {
    return (
      candidates.find((c) => c.hasVoucher) ||
      candidates.find((c) => c.exact) ||
      candidates[0]
    );
  }
  const payable = candidates.filter((c) => c.remaining >= amount);
  return (
    payable.find((c) => c.exact) ||
    payable[0] ||
    candidates.find((c) => c.exact) ||
    candidates[0]
  );
};

const applySalesOne = async ({ invoice, amount, meta, reverse }, session) => {
  const total = money(invoice.TotalAmount);
  const received = money(invoice.RecivedAmount);
  const remaining = money(
    Number(invoice.RemainingAmount) || Math.max(total - received, 0),
  );
  const payAmount = money(amount);

  let nextReceived;
  let nextRemaining;
  let nextPaymentDetail = Array.isArray(invoice.PaymentDetail)
    ? [...invoice.PaymentDetail]
    : [];

  if (reverse) {
    nextReceived = money(received - payAmount);
    if (nextReceived < 0) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        `${labels.knockoffReverseFailed}: ${invoice.SalesInvoice}`,
      );
    }
    nextRemaining = money(Math.max(total - nextReceived, 0));
    nextPaymentDetail = nextPaymentDetail.filter(
      (p) => String(p?.VoucherNumber || "") !== String(meta.VoucherNumber || ""),
    );
  } else {
    if (payAmount > remaining) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        `${labels.knockoffAmountExceedsRemaining}: ${invoice.SalesInvoice}. Required: ${payAmount}, Remaining: ${remaining}`,
      );
    }
    nextReceived = money(received + payAmount);
    nextRemaining = money(Math.max(total - nextReceived, 0));
    nextPaymentDetail.push({
      VoucherNumber: meta.VoucherNumber,
      VoucherType: meta.VoucherType,
      VoucherDate: meta.VoucherDate,
      Ref: meta.Ref || "",
      amount: payAmount,
      at: new Date(),
    });
  }

  await SalesInvoice.findByIdAndUpdate(
    invoice._id,
    {
      RecivedAmount: nextReceived,
      RemainingAmount: nextRemaining,
      PaymentDetail: nextPaymentDetail,
    },
    { session, new: true },
  );
};

const applyDistributorOne = async ({ invoice, amount, reverse }, session) => {
  const total = money(invoice.TotalAmount);
  const received = money(invoice.RecivedAmount);
  const remaining = money(
    Number(invoice.Remaining) || Math.max(total - received, 0),
  );
  const payAmount = money(amount);
  const code =
    invoice.DitributorInvoiceCode || invoice.DcNumber || String(invoice._id);

  let nextReceived;
  let nextRemaining;

  if (reverse) {
    nextReceived = money(received - payAmount);
    if (nextReceived < 0) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        `${labels.knockoffReverseFailed}: ${code}`,
      );
    }
    nextRemaining = money(Math.max(total - nextReceived, 0));
  } else {
    if (payAmount > remaining) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        `${labels.knockoffAmountExceedsRemaining}: ${code}. Required: ${payAmount}, Remaining: ${remaining}`,
      );
    }
    nextReceived = money(received + payAmount);
    nextRemaining = money(Math.max(total - nextReceived, 0));
  }

  await DistrbutorInvoice.findByIdAndUpdate(
    invoice._id,
    {
      RecivedAmount: nextReceived,
      Remaining: nextRemaining,
    },
    { session, new: true },
  );
};

const applyOpeningOne = async (
  { opening, invoiceNumber, amount, reverse },
  session,
) => {
  const invoiceData = Array.isArray(opening.InvoiceData)
    ? opening.InvoiceData.map((row) => row.toObject?.() || { ...row })
    : [];
  const refs = new Set(refVariants(invoiceNumber));
  const idx = invoiceData.findIndex((inv) =>
    refs.has(String(inv?.Invoice || "").trim()),
  );
  if (idx < 0) {
    throw new AppError(
      HTTP_STATUS.NOT_FOUND,
      `${labels.knockoffInvoiceNotFound}: ${invoiceNumber}`,
    );
  }

  const inv = invoiceData[idx];
  const received = money(inv.RecivedAmount);
  const remaining = money(inv.RemaingAmount ?? inv.RemainingAmount);
  const payAmount = money(amount);

  let nextReceived;
  let nextRemaining;

  if (reverse) {
    nextReceived = money(received - payAmount);
    if (nextReceived < 0) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        `${labels.knockoffReverseFailed}: ${invoiceNumber}`,
      );
    }
    nextRemaining = money(remaining + payAmount);
  } else {
    if (payAmount > remaining) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        `${labels.knockoffAmountExceedsRemaining}: ${invoiceNumber}. Required: ${payAmount}, Remaining: ${remaining}`,
      );
    }
    nextReceived = money(received + payAmount);
    nextRemaining = money(Math.max(remaining - payAmount, 0));
  }

  inv.RecivedAmount = nextReceived;
  inv.RemaingAmount = nextRemaining;
  if (inv.RemainingAmount != null) inv.RemainingAmount = nextRemaining;
  invoiceData[idx] = inv;

  await InvoiceOpening.findByIdAndUpdate(
    opening._id,
    { InvoiceData: invoiceData },
    { session, new: true },
  );
};

export const applyInvoiceKnockoff = async ({
  invoiceData = [],
  meta = {},
  reverse = false,
  session,
}) => {
  const rows = Array.isArray(invoiceData) ? invoiceData : [];
  if (!rows.length) return;

  for (const row of rows) {
    const amount = knockoffAmountOf(row);
    if (amount <= 0) {
      throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.knockoffAmountInvalid);
    }

    const ref = invoiceRefOf(row);
    const voucherNumber = String(meta.VoucherNumber || "");
    const salesInvoice = await findSalesInvoice(row, session);
    const distributorInvoice = await findDistributorInvoice(row, session);
    const opening = await findOpeningByInvoiceNumber(ref, session);
    const openingLine = opening ? openingLineOf(opening, ref) : null;

    const candidates = [];
    if (salesInvoice) {
      candidates.push({
        kind: "sales",
        remaining: remainingOfSales(salesInvoice),
        exact:
          sameRef(salesInvoice.SalesInvoice, ref) ||
          sameRef(salesInvoice.SalesFlowRef, ref),
        hasVoucher: (salesInvoice.PaymentDetail || []).some(
          (p) => String(p?.VoucherNumber || "") === voucherNumber,
        ),
        apply: () =>
          applySalesOne(
            {
              invoice: salesInvoice,
              amount,
              meta: { ...meta, Ref: ref },
              reverse,
            },
            session,
          ),
      });
    }
    if (distributorInvoice) {
      candidates.push({
        kind: "dist",
        remaining: remainingOfDistributor(distributorInvoice),
        exact:
          sameRef(distributorInvoice.DitributorInvoiceCode, ref) ||
          sameRef(distributorInvoice.DcNumber, ref),
        hasVoucher: false,
        apply: () =>
          applyDistributorOne(
            {
              invoice: distributorInvoice,
              amount,
              reverse,
            },
            session,
          ),
      });
    }
    if (opening && openingLine) {
      candidates.push({
        kind: "opening",
        remaining: remainingOfOpeningLine(openingLine),
        exact: sameRef(openingLine.Invoice, ref),
        hasVoucher: false,
        apply: () =>
          applyOpeningOne(
            {
              opening,
              invoiceNumber: String(openingLine.Invoice || ref).trim(),
              amount,
              reverse,
            },
            session,
          ),
      });
    }

    const chosen = pickKnockoffTarget(candidates, amount, reverse);
    if (!chosen) {
      throw new AppError(
        HTTP_STATUS.NOT_FOUND,
        `${labels.knockoffInvoiceNotFound}: ${ref}`,
      );
    }
    await chosen.apply();
  }
};
