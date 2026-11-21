/**
 * Simulate both keep checks on tagged leftover groups and find groups
 * our hasFreeLeftover rejects but a ported strictLeftover would keep.
 */
import mongoose from "mongoose";
import dotenv from "dotenv";

dotenv.config();
await mongoose.connect(
  process.env.MONGODB_URI ||
    process.env.MONGO_URI ||
    process.env.DB_URI ||
    process.env.DATABASE_URL,
);

const { Voucher } = await import("../src/model/voucher.model.js");
const { Distributor } = await import(
  "../src/modules/setups/distributorSetups/distributor/distributor.model.js"
);
const { DistrbutorInvoice } = await import(
  "../src/modules/distributor/saleInvoice/saleInvoice.model.js"
);
const { SalesInvoice } = await import(
  "../src/modules/transactions/saleInvoice/salesInvoice.model.js"
);
const { InvoiceOpening } = await import(
  "../src/modules/setups/openings/invoiceOpening/invoiceOpening.model.js"
);
const { oidList } = await import("../src/utils/reportLookups.js");

const text = (v) => String(v ?? "").trim();
const toAmount = (v) => {
  const n = Number(String(v ?? 0).replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
};
const round2 = (v) => Number(toAmount(v).toFixed(2));
const leftoverOf = (line) =>
  Math.max(0, Number((toAmount(line?.Credit) - toAmount(line?.Remain)).toFixed(2)));
const SKIP = new Set(["", "Advance", "UnRealized", "undefined", "null"]);
const isSkipped = (ref) => SKIP.has(text(ref));
const isAdvance = (ref) =>
  isSkipped(text(ref)) || /^(advance|unrealized)\b/i.test(text(ref));
const strictRefOf = (line) => {
  const ref = text(line?.ClientRef2 || line?.Ref || line?.InvoiceRef);
  return isSkipped(ref) || ref.includes(",") ? "" : ref;
};

const hasFreeLeftover = ({ total, remaining, received, credit, remain }) => {
  const cap =
    round2(total) > 0 ? round2(total) : round2(round2(remaining) + round2(received));
  const paid = round2(credit);
  const applied = round2(Math.min(cap > 0 ? cap : paid, paid));
  if (round2(Math.max(0, paid - applied)) <= 0.0001) return false;
  return round2(remain) + 0.0001 >= applied;
};

const planStrict = ({ invoiceAmount, remaining, received, payments }) => {
  const invoiceAmountN = round2(invoiceAmount);
  const receivedN = round2(received);
  const remainingN = round2(remaining);
  const paymentTotal = round2(
    payments.reduce((s, p) => s + toAmount(p.credit), 0),
  );
  const cap =
    invoiceAmountN > 0 ? invoiceAmountN : round2(remainingN + receivedN);
  const targetApplied = round2(Math.min(cap > 0 ? cap : paymentTotal, paymentTotal));
  const leftoverKnockoff = round2(Math.max(0, paymentTotal - targetApplied));
  return { leftoverKnockoff, targetApplied, paymentTotal, cap };
};

const strictKeep = ({ total, remaining, received, credit, remain }) => {
  const plan = planStrict({
    invoiceAmount: total,
    remaining,
    received,
    payments: [{ credit, remain }],
  });
  if (plan.leftoverKnockoff <= 0.0001) return false;
  return round2(remain) + 0.0001 >= plan.targetApplied;
};

const distributors = await Distributor.collection
  .find({}, { projection: { _id: 1 } })
  .toArray();
const ids = distributors.map((d) => String(d._id));
const allowed = new Set(ids);
const values = oidList(ids);

const unused = (as) => ({
  $subtract: [
    { $convert: { input: { $ifNull: [`${as}.Credit`, 0] }, to: "double", onError: 0, onNull: 0 } },
    { $convert: { input: { $ifNull: [`${as}.Remain`, 0] }, to: "double", onError: 0, onNull: 0 } },
  ],
});

const vouchers = await Voucher.collection
  .aggregate(
    [
      {
        $match: {
          $or: [{ "VoucharData.Client": { $in: values } }, { VoucherType: "SR" }],
        },
      },
      {
        $project: {
          VoucherNumber: 1,
          VoucherType: 1,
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

const credits = [];
vouchers.forEach((voucher, vIndex) => {
  (voucher.VoucharData || []).forEach((line, index) => {
    if (!allowed.has(text(line?.Client))) return;
    if (toAmount(line?.Credit) <= 0) return;
    credits.push({ voucher, line, key: `${vIndex}:${index}` });
  });
});

const advanceKeep = new Set();
for (const row of credits) {
  if (leftoverOf(row.line) <= 1) continue;
  if (
    isAdvance(row.line?.ClientRef2) ||
    text(row.voucher?.VoucherType).toUpperCase() === "SR"
  ) {
    advanceKeep.add(row.key);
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

const refs = [...new Set(Object.values(tagged).map((rows) => strictRefOf(rows[0].line)))];

const distInvs = await DistrbutorInvoice.collection
  .find({ DitributorInvoiceCode: { $in: refs } })
  .project({
    DitributorInvoiceCode: 1,
    Remaining: 1,
    RecivedAmount: 1,
    TotalAmount: 1,
    Distrbutor: 1,
  })
  .toArray();
const sales = await SalesInvoice.collection
  .find({
    $or: [{ SalesInvoice: { $in: refs } }, { SalesFlowRef: { $in: refs } }],
  })
  .project({
    SalesInvoice: 1,
    SalesFlowRef: 1,
    RemainingAmount: 1,
    RecivedAmount: 1,
    TotalAmount: 1,
    Client: 1,
  })
  .toArray();
const opening = await InvoiceOpening.collection.findOne(
  {},
  { projection: { InvoiceData: 1 } },
);

const distByRef = new Map(
  distInvs.map((r) => [text(r.DitributorInvoiceCode), r]),
);
const salesByRef = new Map();
for (const row of sales) {
  if (text(row.SalesInvoice)) salesByRef.set(text(row.SalesInvoice), row);
  if (text(row.SalesFlowRef)) salesByRef.set(text(row.SalesFlowRef), row);
}
const openByRef = new Map();
for (const row of opening?.InvoiceData || []) {
  for (const key of [
    row?.Invoice,
    row?.SalesInvoice,
    row?.SalesFlowRef,
    row?.DitributorInvoiceCode,
  ]) {
    const ref = text(key);
    if (ref && !openByRef.has(ref)) openByRef.set(ref, row);
  }
}

const remainOf = (inv) => {
  const remaining = toAmount(
    inv?.RemainingAmount ?? inv?.RemaingAmount ?? inv?.Remaining,
  );
  if (remaining > 0) return remaining;
  const total = toAmount(inv?.TotalAmount ?? inv?.Amount);
  return Math.max(0, total - toAmount(inv?.RecivedAmount));
};

const stateOf = (ref, client) => {
  const dist = distByRef.get(ref);
  const open = openByRef.get(ref);
  const sale = salesByRef.get(ref);
  const match = (row, owner) => Boolean(row) && (!client || text(owner) === client);
  // forDis=Yes order: distributor, opening, sales
  if (match(dist, dist?.Distrbutor)) {
    return {
      total: toAmount(dist.TotalAmount),
      remaining: remainOf(dist),
      received: toAmount(dist.RecivedAmount),
      kind: "distributor",
    };
  }
  if (match(open, open?.Client)) {
    return {
      total: toAmount(open.TotalAmount ?? open.Amount),
      remaining: remainOf(open),
      received: toAmount(open.RecivedAmount),
      kind: "opening",
    };
  }
  if (match(sale, sale?.Client)) {
    return {
      total: toAmount(sale.TotalAmount),
      remaining: remainOf(sale),
      received: toAmount(sale.RecivedAmount),
      kind: "sales",
    };
  }
  // legacy still sets not_found — but ALSO: if client mismatch, try without client?
  if (dist) {
    return {
      total: toAmount(dist.TotalAmount),
      remaining: remainOf(dist),
      received: toAmount(dist.RecivedAmount),
      kind: "distributor-noclient",
    };
  }
  return null;
};

const disagree = [];
let ourTaggedKeep = 0;
let strictTaggedKeep = 0;
let looseNoClientKeep = 0;

for (const [key, rows] of Object.entries(tagged)) {
  const ref = strictRefOf(rows[0].line);
  const client = text(rows[0].line.Client);
  const paid = rows.reduce(
    (s, r) => ({
      credit: s.credit + toAmount(r.line.Credit),
      remain: s.remain + toAmount(r.line.Remain),
    }),
    { credit: 0, remain: 0 },
  );
  const state = stateOf(ref, client);
  const openSum = round2(rows.reduce((s, r) => s + leftoverOf(r.line), 0));

  const ours = state
    ? hasFreeLeftover({ ...state, ...paid })
    : false;
  const strict = state
    ? strictKeep({ ...state, ...paid })
    : false;
  const loose = (() => {
    const s = stateOf(ref, ""); // ignore client match
    return s ? strictKeep({ ...s, ...paid }) : false;
  })();

  if (ours) ourTaggedKeep += rows.length;
  if (strict) strictTaggedKeep += rows.length;
  if (loose) looseNoClientKeep += rows.length;

  if (strict !== ours || (loose && !ours)) {
    disagree.push({
      key,
      ref,
      client,
      openSum,
      rowCount: rows.length,
      paid,
      state,
      ours,
      strict,
      loose,
      vouchers: rows.map((r) => r.voucher.VoucherNumber),
    });
  }
}

console.log(
  JSON.stringify(
    {
      credits: credits.length,
      advanceKeep: advanceKeep.size,
      taggedGroups: Object.keys(tagged).length,
      ourTaggedKeep,
      strictTaggedKeep,
      looseNoClientKeep,
      disagreeCount: disagree.length,
      disagree: disagree.slice(0, 20),
      // estimate if adding loose-only would hit target
      estimatedIfLoose:
        advanceKeep.size +
        // approximate unique rows - rough
        looseNoClientKeep,
    },
    null,
    2,
  ),
);

await mongoose.disconnect();
