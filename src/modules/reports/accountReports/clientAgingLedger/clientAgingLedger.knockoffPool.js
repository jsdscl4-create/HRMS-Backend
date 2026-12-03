import { Voucher } from "../../../../model/voucher.model.js";
import { asNum, oidList } from "../../../../utils/reportLookups.js";
import { DistrbutorInvoice } from "../../../distributor/saleInvoice/saleInvoice.model.js";
import { InvoiceOpening } from "../../../setups/openings/invoiceOpening/invoiceOpening.model.js";
import { SalesInvoice } from "../../../transactions/saleInvoice/salesInvoice.model.js";
import { SalesInvoiceReturn } from "../../../transactions/saleInvoiceReturn/saleInvoiceReturn.model.js";

/**
 * Knockoff pool — the same credit lines the old "Knockoff Remaining" screen
 * lists (`getKnockoffPoolVouchers`). A voucher credit line is in the pool when
 * more than 1 of it is still unused (Credit − Remain) and either
 *   - it is tagged Advance / UnRealized / blank, or the voucher is a sales return, or
 *   - it is tagged to ONE invoice, but the payments against that invoice are
 *     more than the invoice needed (so the extra is still free).
 */

const SKIP_REFS = new Set(["", "Advance", "UnRealized", "undefined", "null"]);
const BATCH = 500;

const text = (value) => String(value ?? "").trim();

const toAmount = (value) => {
  const number = Number(String(value ?? 0).replace(/,/g, ""));
  return Number.isFinite(number) ? number : 0;
};

const round2 = (value) => Number(toAmount(value).toFixed(2));

const leftoverOf = (line) =>
  Math.max(0, Number((toAmount(line?.Credit) - toAmount(line?.Remain)).toFixed(2)));

const isSkippedRef = (ref) => SKIP_REFS.has(text(ref));

const isAdvanceRef = (ref) => {
  const key = text(ref);
  return isSkippedRef(key) || /^(advance|unrealized)\b/i.test(key);
};

const isSalesReturn = (voucher) =>
  text(voucher?.VoucherType).toUpperCase() === "SR";

const salesReturnNumberOf = (voucherNumber) =>
  String(voucherNumber || "").replace(/^SR/i, "");

/** The one invoice a line is tagged to ("" when none, many, or a mixed tag). */
const strictRefOf = (line) => {
  const chq = Array.isArray(line?.ChqRef)
    ? line.ChqRef
    : line?.ChqRef
      ? [line.ChqRef]
      : [];
  if (chq.length > 1) return "";
  if (chq.length === 1) {
    const ref = text(chq[0]?.ref);
    return isSkippedRef(ref) || ref.includes(",") ? "" : ref;
  }
  const ref = text(line?.ClientRef2 || line?.Ref || line?.InvoiceRef);
  return isSkippedRef(ref) || ref.includes(",") ? "" : ref;
};

const unused = (as) => ({
  $subtract: [
    { $convert: { input: { $ifNull: [`${as}.Credit`, 0] }, to: "double", onError: 0, onNull: 0 } },
    { $convert: { input: { $ifNull: [`${as}.Remain`, 0] }, to: "double", onError: 0, onNull: 0 } },
  ],
});

/** Match invoice / ClientRef2 whether stored as string or number in Mongo. */
const refMatchValues = (refs = []) => {
  const out = [];
  const seen = new Set();
  for (const raw of refs) {
    const key = text(raw);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(key);
    if (/^\d+$/.test(key)) {
      const asNumber = Number(key);
      if (Number.isSafeInteger(asNumber) && !seen.has(asNumber)) {
        seen.add(asNumber);
        out.push(asNumber);
      }
    }
  }
  return out;
};

const chunk = (items, size = BATCH) => {
  const out = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
};

/** Run async work over items with a fixed concurrency cap. */
const mapPool = async (items, concurrency, worker) => {
  if (!items.length) return [];
  const results = new Array(items.length);
  let next = 0;
  const runners = Array.from(
    { length: Math.min(concurrency, items.length) },
    async () => {
      while (next < items.length) {
        const index = next;
        next += 1;
        results[index] = await worker(items[index], index);
      }
    },
  );
  await Promise.all(runners);
  return results;
};

/**
 * Credit lines with more than 1 unused, for the given parties or any sales return.
 * Party lists are loaded in chunks so we never fall back to a full-collection scan.
 */
const loadLeftoverVouchersForChunk = (ids, values, { startDate, endDate } = {}) => {
  const match = {
    $or: [{ "VoucharData.Client": { $in: values } }, { VoucherType: "SR" }],
  };
  // Optional VoucherDate filter (Knockoff Remaining intentional improvement; off = legacy all-open).
  if (startDate && endDate) {
    match.VoucherDate = { $gte: startDate, $lte: endDate };
  }

  return Voucher.collection
    .aggregate(
      [
        { $match: match },
        {
          $project: {
            VoucherNumber: 1,
            VoucherType: 1,
            VoucherDate: 1,
            VoucharData: 1,
          },
        },
        {
          $addFields: {
            VoucharData: {
              $filter: {
                input: "$VoucharData",
                as: "vd",
                cond: {
                  $and: [
                    { $gt: [unused("$$vd"), 1] },
                    {
                      $or: [
                        {
                          $in: [
                            { $toString: { $ifNull: ["$$vd.Client", ""] } },
                            ids,
                          ],
                        },
                        {
                          $eq: [
                            { $toUpper: { $ifNull: ["$VoucherType", ""] } },
                            "SR",
                          ],
                        },
                      ],
                    },
                  ],
                },
              },
            },
          },
        },
        { $match: { "VoucharData.0": { $exists: true } } },
      ],
      { allowDiskUse: true },
    )
    .toArray();
};

const loadLeftoverVouchers = async (ids, values, options = {}) => {
  // oidList doubles ids — keep each chunk small for the planner.
  const idChunks = chunk(ids, 150);
  const results = await mapPool(idChunks, 4, async (idChunk) => {
    const chunkValues = oidList(idChunk);
    return loadLeftoverVouchersForChunk(idChunk, chunkValues, options);
  });
  // SR vouchers can repeat across chunks — dedupe by voucher _id / number.
  const seen = new Set();
  const out = [];
  for (const batch of results) {
    for (const voucher of batch || []) {
      const key =
        text(voucher?._id) ||
        `${text(voucher?.VoucherNumber)}::${text(voucher?.VoucherDate)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(voucher);
    }
  }
  return out;
};

/** Sales-return vouchers with no client on the credit line borrow the return's client. */
const attachReturnClients = async (vouchers) => {
  const numbers = [
    ...new Set(
      vouchers
        .filter(isSalesReturn)
        .map((voucher) => salesReturnNumberOf(voucher.VoucherNumber))
        .filter(Boolean),
    ),
  ];
  if (!numbers.length) return vouchers;

  const returns = new Map();
  const batches = chunk(numbers);
  await mapPool(batches, 6, async (batch) => {
    const docs = await SalesInvoiceReturn.collection
      .find({ SalesReturnNumber: { $in: batch } })
      .project({ SalesReturnNumber: 1, Client: 1 })
      .toArray();
    for (const doc of docs) {
      returns.set(text(doc.SalesReturnNumber), doc);
      returns.set(`SR${text(doc.SalesReturnNumber)}`, doc);
    }
  });

  return vouchers.map((voucher) => {
    if (!isSalesReturn(voucher)) return voucher;
    const sr =
      returns.get(voucher.VoucherNumber) ||
      returns.get(salesReturnNumberOf(voucher.VoucherNumber));
    if (!sr || !text(sr.Client)) return voucher;
    const lines = voucher.VoucharData || [];
    let target = lines.findIndex(
      (line) => toAmount(line?.Credit) > 0 && text(line?.Client),
    );
    if (target < 0) {
      let max = 0;
      lines.forEach((line, index) => {
        const credit = toAmount(line?.Credit);
        if (credit > max) {
          max = credit;
          target = index;
        }
      });
    }
    if (target < 0) return voucher;
    return {
      ...voucher,
      VoucharData: lines.map((line, index) =>
        index !== target || text(line?.Client) ? line : { ...line, Client: sr.Client },
      ),
    };
  });
};

/** Credit / Remain paid against each client + invoice, across all vouchers. */
const loadTaggedTotals = async (refs, allowed, values) => {
  const totals = {};
  const batches = chunk(refs);
  // Prefer ref match alone — Client `$in` with thousands of values hurts more than it helps.
  await mapPool(batches, 6, async (batch) => {
    const batchSet = new Set(batch.map(text));
    const matchValues = refMatchValues(batch);
    if (!matchValues.length) return;
    const lineMatch = {
      $or: [
        { "VoucharData.ClientRef2": { $in: matchValues } },
        { "VoucharData.Ref": { $in: matchValues } },
        { "VoucharData.InvoiceRef": { $in: matchValues } },
      ],
    };
    const lines = await Voucher.collection
      .aggregate(
        [
          { $match: lineMatch },
          { $project: { VoucharData: 1 } },
          { $unwind: "$VoucharData" },
          { $match: lineMatch },
          { $replaceRoot: { newRoot: "$VoucharData" } },
          {
            $project: {
              Client: 1,
              ClientRef2: 1,
              Ref: 1,
              InvoiceRef: 1,
              Credit: 1,
              Remain: 1,
              ChqRef: 1,
            },
          },
        ],
        { allowDiskUse: true },
      )
      .toArray();
    for (const line of lines) {
      if (!allowed.has(text(line.Client))) continue;
      if (toAmount(line.Credit) <= 0) continue;
      const ref = strictRefOf(line);
      if (!ref || !batchSet.has(ref)) continue;
      const key = `${text(line.Client)}::${ref}`;
      if (!totals[key]) totals[key] = { credit: 0, remain: 0 };
      totals[key].credit = round2(totals[key].credit + toAmount(line.Credit));
      totals[key].remain = round2(totals[key].remain + toAmount(line.Remain));
    }
  });
  return totals;
};

const remainOf = (invoice) => {
  const remaining = toAmount(
    invoice?.RemainingAmount ?? invoice?.RemaingAmount ?? invoice?.Remaining,
  );
  if (remaining > 0) return remaining;
  const total = toAmount(invoice?.TotalAmount ?? invoice?.Amount);
  return Math.max(0, total - toAmount(invoice?.RecivedAmount));
};

/** Which invoice a ref points to for this client — distributor invoices first (forDis=Yes). */
const loadInvoiceStates = async (refs, clientsByRef) => {
  if (!refs.length) return {};
  const sales = [];
  const distributors = [];
  const batches = chunk(refs);
  await mapPool(batches, 6, async (batch) => {
    const matchValues = refMatchValues(batch);
    const [saleDocs, distDocs] = await Promise.all([
      SalesInvoice.collection
        .find({
          $or: [
            { SalesInvoice: { $in: matchValues } },
            { SalesFlowRef: { $in: matchValues } },
          ],
        })
        .project({
          SalesInvoice: 1,
          SalesFlowRef: 1,
          RemainingAmount: 1,
          RecivedAmount: 1,
          TotalAmount: 1,
          Client: 1,
        })
        .toArray(),
      DistrbutorInvoice.collection
        .find({ DitributorInvoiceCode: { $in: matchValues } })
        .project({
          DitributorInvoiceCode: 1,
          Remaining: 1,
          RecivedAmount: 1,
          TotalAmount: 1,
          Distrbutor: 1,
        })
        .toArray(),
    ]);
    sales.push(...saleDocs);
    distributors.push(...distDocs);
  });
  const opening = await InvoiceOpening.collection.findOne(
    {},
    { projection: { InvoiceData: 1 } },
  );

  const salesByRef = new Map();
  for (const row of sales) {
    if (text(row.SalesInvoice)) salesByRef.set(text(row.SalesInvoice), row);
    if (text(row.SalesFlowRef)) salesByRef.set(text(row.SalesFlowRef), row);
  }
  const distributorByRef = new Map(
    distributors.map((row) => [text(row.DitributorInvoiceCode), row]),
  );
  const openingByRef = new Map();
  for (const row of opening?.InvoiceData || []) {
    for (const key of [row?.Invoice, row?.SalesInvoice, row?.SalesFlowRef, row?.DitributorInvoiceCode]) {
      const ref = text(key);
      if (ref && !openingByRef.has(ref)) openingByRef.set(ref, row);
    }
  }

  const states = {};
  for (const ref of refs) {
    const client = text(clientsByRef[ref]);
    const match = (row, owner) => Boolean(row) && (!client || text(owner) === client);
    const dist = distributorByRef.get(ref);
    const open = openingByRef.get(ref);
    const sale = salesByRef.get(ref);
    if (match(dist, dist?.Distrbutor)) {
      states[ref] = {
        remaining: remainOf(dist),
        received: toAmount(dist.RecivedAmount),
        total: toAmount(dist.TotalAmount),
      };
    } else if (match(open, open?.Client)) {
      states[ref] = {
        remaining: remainOf(open),
        received: toAmount(open.RecivedAmount),
        total: toAmount(open.TotalAmount ?? open.Amount),
      };
    } else if (match(sale, sale?.Client)) {
      states[ref] = {
        remaining: remainOf(sale),
        received: toAmount(sale.RecivedAmount),
        total: toAmount(sale.TotalAmount),
      };
    }
  }
  return states;
};

/**
 * Same keep test as legacy strictLeftoverInKnockoffPool / planStrictInvoiceKnockOff:
 * payments exceed what the invoice can absorb, and Remain already covers that absorb amount.
 */
const hasFreeLeftover = ({ total, remaining, received, credit, remain }) => {
  const invoiceAmountN = round2(total);
  const receivedN = round2(received);
  const remainingN = round2(remaining);
  const paymentTotal = round2(credit);
  const cap =
    invoiceAmountN > 0 ? invoiceAmountN : round2(remainingN + receivedN);
  const targetApplied = round2(
    Math.min(cap > 0 ? cap : paymentTotal, paymentTotal),
  );
  const leftoverKnockoff = round2(Math.max(0, paymentTotal - targetApplied));
  if (leftoverKnockoff <= 0.0001) return false;
  return round2(remain) + 0.0001 >= targetApplied;
};

/**
 * Full kept knockoff pool lines (same keep rules as legacy getKnockoffPoolVouchers).
 * Used by Knockoff Remaining report; Client Aging maps these to { clientId, storeId, open }.
 */
export const loadKnockoffPoolLines = async (
  partyIds,
  { startDate = null, endDate = null } = {},
) => {
  const ids = partyIds.map(text).filter(Boolean);
  if (!ids.length) return [];
  ensureKnockoffPoolIndexes().catch(() => {});
  const allowed = new Set(ids);

  const values = oidList(ids);
  const raw = await loadLeftoverVouchers(ids, values, { startDate, endDate });
  const vouchers = await attachReturnClients(raw);

  const credits = [];
  vouchers.forEach((voucher, vIndex) => {
    (voucher.VoucharData || []).forEach((line, index) => {
      if (!allowed.has(text(line?.Client))) return;
      if (toAmount(line?.Credit) <= 0) return;
      credits.push({ voucher, line, key: `${vIndex}:${index}` });
    });
  });

  const keep = new Set();
  for (const row of credits) {
    if (leftoverOf(row.line) <= 1) continue;
    if (isAdvanceRef(row.line?.ClientRef2) || isSalesReturn(row.voucher)) {
      keep.add(row.key);
    }
  }

  const tagged = {};
  for (const row of credits) {
    if (leftoverOf(row.line) <= 1) continue;
    const ref = strictRefOf(row.line);
    if (!ref) continue;
    const key = `${text(row.line.Client)}::${ref}`;
    (tagged[key] ||= []).push(row);
  }

  const refs = [
    ...new Set(Object.values(tagged).map((rows) => strictRefOf(rows[0].line))),
  ];
  const clientsByRef = {};
  for (const rows of Object.values(tagged)) {
    const ref = strictRefOf(rows[0].line);
    if (!clientsByRef[ref]) clientsByRef[ref] = rows[0].line.Client;
  }
  const [totals, states] = await Promise.all([
    loadTaggedTotals(refs, allowed, values),
    loadInvoiceStates(refs, clientsByRef),
  ]);

  for (const [key, rows] of Object.entries(tagged)) {
    const state = states[strictRefOf(rows[0].line)];
    if (!state) continue;
    const paid =
      totals[key] ||
      rows.reduce(
        (sum, row) => ({
          credit: sum.credit + toAmount(row.line.Credit),
          remain: sum.remain + toAmount(row.line.Remain),
        }),
        { credit: 0, remain: 0 },
      );
    if (hasFreeLeftover({ ...state, ...paid })) {
      for (const row of rows) keep.add(row.key);
    }
  }

  return credits
    .filter((row) => keep.has(row.key))
    .map((row) => {
      const openCredit = leftoverOf(row.line);
      return {
        voucherNumber: text(row.voucher?.VoucherNumber),
        voucherDate: text(row.voucher?.VoucherDate).slice(0, 10),
        voucherType: text(row.voucher?.VoucherType),
        clientId: text(row.line.Client),
        storeId: text(row.line.store || row.line.Store),
        clientRef2: text(row.line.ClientRef2),
        narration: text(row.line.Narration),
        debit: toAmount(row.line.Debit),
        creditOriginal: toAmount(row.line.Credit),
        remainOriginal: toAmount(row.line.Remain),
        openCredit: asNum(openCredit),
      };
    })
    .filter((row) => row.openCredit > 0);
};

/**
 * Pool lines for the given parties: [{ clientId, storeId, open }].
 * `storeId` is the raw voucher line store (`store` then `Store`).
 */
export const loadKnockoffPool = async (partyIds) => {
  const lines = await loadKnockoffPoolLines(partyIds);
  return lines.map((row) => ({
    clientId: row.clientId,
    storeId: row.storeId,
    open: row.openCredit,
  }));
};

let indexesReady = false;

export const ensureKnockoffPoolIndexes = async () => {
  if (indexesReady) return;
  indexesReady = true;
  try {
    const opts = { background: true };
    await Promise.all([
      Voucher.collection.createIndex({ "VoucharData.Client": 1 }, opts),
      Voucher.collection.createIndex({ VoucherType: 1 }, opts),
      Voucher.collection.createIndex({ VoucherDate: 1 }, opts),
      Voucher.collection.createIndex({ "VoucharData.ClientRef2": 1 }, opts),
      SalesInvoiceReturn.collection.createIndex({ SalesReturnNumber: 1 }, opts),
    ]);
  } catch {
    // Index create may race / already exist — allow retry next boot.
    indexesReady = false;
  }
};
