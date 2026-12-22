import mongoose from "mongoose";
import { HTTP_STATUS } from "../constants/httpStatus.js";
import { AppError } from "../errors/AppError.js";
import { labels } from "../labels/index.js";
import { DistrbutorInvoice } from "../modules/distributor/saleInvoice/saleInvoice.model.js";
import { InvoiceOpening } from "../modules/setups/openings/invoiceOpening/invoiceOpening.model.js";
import { SalesInvoice } from "../modules/transactions/saleInvoice/salesInvoice.model.js";
import { SalesInvoiceReturn } from "../modules/transactions/saleInvoiceReturn/saleInvoiceReturn.model.js";
import { money } from "./number.js";
import { idMatchList, idOf } from "./objectId.js";
import { ClientOpening } from "../modules/setups/openings/clientOpening/clientOpening.model.js";
import Voucher from "../model/voucher.model.js";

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

/** Advance / Unrealize — cheque without invoice knock-off. */
const isAdvanceRef = (value) => {
  const ref = String(value || "")
    .trim()
    .toLowerCase();
  return ref === "advance" || ref === "unrealize";
};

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
  // Pending cheque already cuts RemainingAmount and does not raise RecivedAmount.
  // Cash / knockoff must subtract from that remaining, not rebuild Total − Received.
  const remaining = remainingStoredOrBalance(
    total,
    received,
    invoice.RemainingAmount,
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
    nextRemaining = money(Math.min(total, remaining + payAmount));
    nextPaymentDetail = nextPaymentDetail.filter((p) => {
      if (Array.isArray(p)) return true;
      const voucher = String(p?.VoucherNumber || p?.voucherNumber || "");
      return voucher !== String(meta.VoucherNumber || "");
    });
  } else {
    if (payAmount > remaining) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        `${labels.knockoffAmountExceedsRemaining}: ${invoice.SalesInvoice}. Required: ${payAmount}, Remaining: ${remaining}`,
      );
    }
    nextReceived = money(received + payAmount);
    nextRemaining = money(Math.max(remaining - payAmount, 0));
    if (String(meta.VoucherType || "") === "CR") {
      nextPaymentDetail.push({
        type: "Cash",
        Amount: payAmount,
        voucherNumber: meta.VoucherNumber,
        VoucherNumber: meta.VoucherNumber,
        date: new Date(),
        createdBy: meta.createdBy || "",
      });
    } else {
      nextPaymentDetail.push({
        VoucherNumber: meta.VoucherNumber,
        VoucherType: meta.VoucherType,
        VoucherDate: meta.VoucherDate,
        Ref: meta.Ref || "",
        amount: payAmount,
        at: new Date(),
      });
    }
  }

  await SalesInvoice.findByIdAndUpdate(
    invoice._id,
    {
      RecivedAmount: nextReceived,
      RemainingAmount: nextRemaining,
      PaymentDetail: nextPaymentDetail,
    },
    { session, returnDocument: 'after' },
  );
};

const applyDistributorOne = async ({ invoice, amount, reverse }, session) => {
  const total = money(invoice.TotalAmount);
  const received = money(invoice.RecivedAmount);
  const remaining = remainingStoredOrBalance(
    total,
    received,
    invoice.Remaining,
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
    nextRemaining = money(Math.min(total, remaining + payAmount));
  } else {
    if (payAmount > remaining) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        `${labels.knockoffAmountExceedsRemaining}: ${code}. Required: ${payAmount}, Remaining: ${remaining}`,
      );
    }
    nextReceived = money(received + payAmount);
    nextRemaining = money(Math.max(remaining - payAmount, 0));
  }

  await DistrbutorInvoice.findByIdAndUpdate(
    invoice._id,
    {
      RecivedAmount: nextReceived,
      Remaining: nextRemaining,
    },
    { session, returnDocument: 'after' },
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
    { session, returnDocument: 'after' },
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
        hasVoucher: (salesInvoice.PaymentDetail || []).some((p) => {
          if (Array.isArray(p)) return false;
          const voucher = String(p?.VoucherNumber || p?.voucherNumber || "");
          return voucher === voucherNumber;
        }),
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


const todayStr = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD

// String-safe number
const amount = (path) => ({
  $convert: { input: path, to: "double", onError: 0, onNull: 0 },
});

const sumDebitCredit = (prefix) => ({
  $group: {
    _id: null,
    debit: { $sum: amount(`$${prefix}.Debit`) },
    credit: { $sum: amount(`$${prefix}.Credit`) },
  },
});

const netOf = (row) => (row?.debit || 0) - (row?.credit || 0);

// Aaj ko cover karne wala opening, warna latest. Sirf _id + DateStart (ClientData load nahi hota)
const findOpening = async (today) => {
  const [current] = await ClientOpening.aggregate([
    { $match: { DateStart: { $lte: today }, DateEnd: { $gte: today } } },
    { $limit: 1 },
    { $project: { DateStart: 1 } },
  ]);
  if (current) return current;

  const [latest] = await ClientOpening.aggregate([
    { $sort: { DateStart: -1 } },
    { $limit: 1 },
    { $project: { DateStart: 1 } },
  ]);
  return latest || null;
};

// Opening: filter party lines in-place (no full 15k unwind)
const openingNet = async (openingId, ids) => {
  const [row] = await ClientOpening.aggregate([
    { $match: { _id: openingId } },
    {
      $project: {
        lines: {
          $filter: {
            input: { $ifNull: ["$ClientData", []] },
            as: "line",
            cond: { $in: ["$$line.Client", ids] },
          },
        },
      },
    },
    {
      $project: {
        debit: {
          $sum: {
            $map: {
              input: "$lines",
              as: "line",
              in: {
                $convert: {
                  input: "$$line.Debit",
                  to: "double",
                  onError: 0,
                  onNull: 0,
                },
              },
            },
          },
        },
        credit: {
          $sum: {
            $map: {
              input: "$lines",
              as: "line",
              in: {
                $convert: {
                  input: "$$line.Credit",
                  to: "double",
                  onError: 0,
                  onNull: 0,
                },
              },
            },
          },
        },
      },
    },
  ]);
  return netOf(row);
};

const dayStartUtc = (day) => {
  const [y, m, d] = String(day).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0));
};

const nextDayUtc = (day) => {
  const [y, m, d] = String(day).split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + 1);
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
};

/** Legacy string dates + HRMS Date dates — half-open [from, to+1). */
const voucherDateRangeMatch = (fromDay, toDay) => {
  const toExclusive = nextDayUtc(toDay);
  return {
    $or: [
      { VoucherDate: { $gte: String(fromDay), $lt: String(toExclusive) } },
      {
        VoucherDate: {
          $gte: dayStartUtc(fromDay),
          $lt: dayStartUtc(toExclusive),
        },
      },
    ],
  };
};

/**
 * Fast path: Client/Distrbutor indexes (avoid $or date COLLSCAN on 500k+ vouchers).
 * Use collection driver so Mongoose does not cast legacy string VoucherDate -> Date.
 */
const vouchersNet = async (start, asOf, ids) => {
  const vouchers = Voucher.collection;
  const toExclusive = nextDayUtc(asOf);
  const stringDate = {
    VoucherDate: { $gte: String(start), $lt: String(toExclusive) },
  };
  const objectDate = {
    VoucherDate: {
      $gte: dayStartUtc(start),
      $lt: dayStartUtc(toExclusive),
    },
  };
  // Only indexed party fields (lowercase distributor has no index → COLLSCAN).
  const partyFields = ["VoucharData.Client", "VoucharData.Distrbutor"];

  const idLists = await Promise.all(
    partyFields.flatMap((field) => [
      vouchers.distinct("_id", { [field]: { $in: ids }, ...stringDate }),
      vouchers.distinct("_id", { [field]: { $in: ids }, ...objectDate }),
    ]),
  );

  const uniqueIds = idMatchList(
    idLists.flat().map((value) => String(value)),
  );

  if (!uniqueIds.length) return 0;

  const [row] = await vouchers
    .aggregate([
      { $match: { _id: { $in: uniqueIds } } },
      {
        $project: {
          lines: {
            $filter: {
              input: { $ifNull: ["$VoucharData", []] },
              as: "line",
              cond: {
                $or: [
                  { $in: ["$$line.Client", ids] },
                  { $in: ["$$line.Distrbutor", ids] },
                  { $in: ["$$line.distributor", ids] },
                ],
              },
            },
          },
        },
      },
      { $match: { "lines.0": { $exists: true } } },
      { $unwind: "$lines" },
      sumDebitCredit("lines"),
    ])
    .toArray();
  return netOf(row);
};

const asOfDay = (value) => {
  if (!value) return todayStr();
  const text = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) return todayStr();
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

/**
 * Net ledger = opening (Debit - Credit) + vouchers (opening DateStart -> asOf)
 *   plus  (+) => distributor se lena hai
 *   minus (-) => advance
 * @param {string|object} clientId
 * @param {string|Date} [asOfDate] delivery / invoice date (defaults today)
 */
export const loadClientLedger = async (clientId, asOfDate) => {
  const id = String(clientId?._id ?? clientId ?? "").trim();
  if (!mongoose.Types.ObjectId.isValid(id)) return 0;

  // id kahin ObjectId aur kahin String store ho sakti hai — dono match
  const ids = [new mongoose.Types.ObjectId(id), id];

  const asOf = asOfDay(asOfDate);
  const opening = await findOpening(asOf);
  const start = opening?.DateStart || "2000-01-01";

  const [openingBal, voucherBal] = await Promise.all([
    opening ? openingNet(opening._id, ids) : 0,
    vouchersNet(start, asOf, ids),
  ]);

  return Number((openingBal + voucherBal).toFixed(2));
};

/**
 * Advance = unused **party Credit** on lines tagged ClientRef2 ≈ Advance.
 *
 * Debit never counts (e.g. Debit distributor + Credit bank with Advance tag
 * used to inflate credit room). Real advance receipt is Credit party.
 * Remain = already knocked-off / adjusted amount.
 */
const partyAdvanceIdVariants = (partyId) => {
  const id = String(partyId?._id ?? partyId ?? "").trim();
  if (!id || !mongoose.Types.ObjectId.isValid(id)) return [];
  return [new mongoose.Types.ObjectId(id), id];
};

const partyAdvanceLineMatch = (ids) => ({
  $or: [
    { "VoucharData.Client": { $in: ids } },
    { "VoucharData.Distrbutor": { $in: ids } },
    { "VoucharData.distributor": { $in: ids } },
  ],
});

/** Shared unwind + Credit-only unused Advance stages (after initial $match). */
export const partyAdvanceUnusedStages = (ids, { withLineIndex = false } = {}) => {
  const partyMatch = partyAdvanceLineMatch(ids);
  return [
    {
      $unwind: withLineIndex
        ? { path: "$VoucharData", includeArrayIndex: "lineIndex" }
        : "$VoucharData",
    },
    {
      $match: {
        "VoucharData.ClientRef2": { $regex: /advance/i },
        ...partyMatch,
      },
    },
    {
      $addFields: {
        _credit: {
          $convert: {
            input: { $ifNull: ["$VoucharData.Credit", 0] },
            to: "double",
            onError: 0,
            onNull: 0,
          },
        },
        _used: {
          $convert: {
            input: { $ifNull: ["$VoucharData.Remain", 0] },
            to: "double",
            onError: 0,
            onNull: 0,
          },
        },
      },
    },
    // Only Credit advances — Debit party lines never add to advance room
    { $match: { $expr: { $gt: ["$_credit", 0] } } },
    {
      $addFields: {
        _available: { $subtract: ["$_credit", "$_used"] },
      },
    },
    { $match: { $expr: { $gt: ["$_available", 0] } } },
  ];
};

/**
 * Unused Advance voucher balance for a customer or distributor.
 * Credit-only (see partyAdvanceUnusedStages). Net ledger can still be +ve when
 * pending > advance — credit UI must use this, not `ledger < 0`.
 */
export const loadPartyAdvanceBalance = async (partyId) => {
  const ids = partyAdvanceIdVariants(partyId);
  if (!ids.length) return 0;

  const partyMatch = partyAdvanceLineMatch(ids);
  const [row] = await Voucher.aggregate([
    { $match: partyMatch },
    ...partyAdvanceUnusedStages(ids),
    {
      $group: {
        _id: null,
        advance: { $sum: "$_available" },
      },
    },
  ]);

  return Number((row?.advance || 0).toFixed(2));
};

/**
 * Unused Advance lines for adjust / knockoff UI (same Credit-only rule).
 */
export const loadPartyAdvanceLines = async (partyId) => {
  const ids = partyAdvanceIdVariants(partyId);
  if (!ids.length) return [];

  const partyMatch = partyAdvanceLineMatch(ids);
  return Voucher.aggregate([
    { $match: partyMatch },
    ...partyAdvanceUnusedStages(ids, { withLineIndex: true }),
    {
      $project: {
        _id: 0,
        voucherNumber: "$VoucherNumber",
        voucherType: "$VoucherType",
        entryId: {
          $ifNull: ["$VoucharData.id", { $add: ["$lineIndex", 1] }],
        },
        available: "$_available",
      },
    },
    { $sort: { voucherNumber: -1 } },
  ]);
};

const postedVoucherStatus = { $in: [true, "Post", "true", "1", 1] };

const linePartyId = (line) =>
  String(
    line?.Client?._id ??
      line?.Client ??
      line?.Distrbutor?._id ??
      line?.Distrbutor ??
      line?.distributor?._id ??
      line?.distributor ??
      "",
  ).trim();

const lineHasParty = (line) => Boolean(linePartyId(line));

/**
 * Sales-return customer credit can be knocked off.
 * Prefer the party credit line. Older SR vouchers may omit Client — then
 * the largest credit line is the customer net, not a discount credit.
 */
export const isSalesReturnKnockoffLine = (voucher, line, lines = []) => {
  if (String(voucher?.VoucherType || "").trim().toUpperCase() !== "SR") {
    return false;
  }
  const credit = Number(line?.Credit) || 0;
  if (credit <= 0) return false;
  if (lineHasParty(line)) return true;

  const rows = Array.isArray(lines) ? lines : [];
  if (
    rows.some(
      (row) => (Number(row?.Credit) || 0) > 0 && lineHasParty(row),
    )
  ) {
    return false;
  }
  const maxCredit = rows.reduce(
    (max, row) => Math.max(max, Number(row?.Credit) || 0),
    0,
  );
  return credit === maxCredit;
};

/**
 * Unused posted sales-return credit for a customer or distributor.
 * SR party lines are not tagged Advance, so advance knockoff skips them.
 */
export const loadPartySalesReturnLines = async (partyId) => {
  const ids = partyAdvanceIdVariants(partyId);
  if (!ids.length) return [];
  const want = new Set(ids.map((id) => String(id)));

  const returns = await SalesInvoiceReturn.find({
    Client: { $in: ids },
    PostStatus: true,
  })
    .select("SalesReturnNumber")
    .lean();

  const returnNumbers = [
    ...new Set(
      returns
        .map((row) => String(row.SalesReturnNumber || "").trim())
        .filter(Boolean),
    ),
  ];
  const voucherNumbers = returnNumbers.map((number) => `SR${number}`);

  const or = [
    { "VoucharData.Client": { $in: ids } },
    { "VoucharData.Distrbutor": { $in: ids } },
    { "VoucharData.distributor": { $in: ids } },
  ];
  if (voucherNumbers.length) or.push({ VoucherNumber: { $in: voucherNumbers } });
  if (returnNumbers.length) or.push({ Ref: { $in: returnNumbers } });

  const vouchers = await Voucher.find({
    VoucherType: "SR",
    status: postedVoucherStatus,
    $or: or,
  })
    .select("VoucherNumber VoucherType Ref VoucharData")
    .lean();

  const ownedNumbers = new Set(voucherNumbers);
  const ownedRefs = new Set(returnNumbers);
  const out = [];

  for (const voucher of vouchers) {
    const lines = Array.isArray(voucher.VoucharData) ? voucher.VoucharData : [];
    const returnOwned =
      ownedNumbers.has(String(voucher.VoucherNumber || "")) ||
      ownedRefs.has(String(voucher.Ref || "").trim());

    lines.forEach((line, index) => {
      if (!isSalesReturnKnockoffLine(voucher, line, lines)) return;
      const party = linePartyId(line);
      if (party) {
        if (!want.has(party)) return;
      } else if (!returnOwned) {
        return;
      }

      const credit = Number(line.Credit) || 0;
      const used = Number(line.Remain) || 0;
      const available = money(Math.max(credit - used, 0));
      if (available <= 0) return;

      const entryId = Number(line.id);
      out.push({
        voucherNumber: voucher.VoucherNumber,
        voucherType: voucher.VoucherType,
        entryId: Number.isFinite(entryId) && entryId > 0 ? entryId : index + 1,
        available,
      });
    });
  }

  out.sort((a, b) =>
    String(b.voucherNumber).localeCompare(String(a.voucherNumber)),
  );
  return out;
};

