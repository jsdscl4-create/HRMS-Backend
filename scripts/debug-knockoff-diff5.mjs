/**
 * Find leftover>1 distributor credit lines that are NOT in our advance/SR keep set
 * and would be candidates for the +6 gap. Classify why they're dropped.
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

const { loadKnockoffPoolLines } = await import(
  "../src/modules/reports/accountReports/clientAgingLedger/clientAgingLedger.knockoffPool.js"
);
const { Distributor } = await import(
  "../src/modules/setups/distributorSetups/distributor/distributor.model.js"
);
const { Voucher } = await import("../src/model/voucher.model.js");
const { oidList } = await import("../src/utils/reportLookups.js");

const text = (v) => String(v ?? "").trim();
const toAmount = (v) => {
  const n = Number(String(v ?? 0).replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
};
const leftoverOf = (line) =>
  Math.max(0, Number((toAmount(line?.Credit) - toAmount(line?.Remain)).toFixed(2)));
const SKIP = new Set(["", "Advance", "UnRealized", "undefined", "null"]);
const isAdvance = (ref) => {
  const key = text(ref);
  return SKIP.has(key) || /^(advance|unrealized)\b/i.test(key);
};

const distributors = await Distributor.collection
  .find({}, { projection: { DistrbutorName: 1 } })
  .toArray();
const byId = new Map(
  distributors.map((d) => [String(d._id), text(d.DistrbutorName)]),
);
const ids = [...byId.keys()];
const values = oidList(ids);
const allowed = new Set(ids);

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
      { $unwind: "$VoucharData" },
      {
        $match: {
          $expr: {
            $and: [
              { $gt: [unused("$VoucharData"), 1] },
              {
                $or: [
                  {
                    $in: [
                      { $toString: { $ifNull: ["$VoucharData.Client", ""] } },
                      ids,
                    ],
                  },
                  { $eq: [{ $toUpper: { $ifNull: ["$VoucherType", ""] } }, "SR"] },
                ],
              },
            ],
          },
        },
      },
      {
        $project: {
          VoucherNumber: 1,
          VoucherType: 1,
          Client: "$VoucharData.Client",
          Credit: "$VoucharData.Credit",
          Remain: "$VoucharData.Remain",
          ClientRef2: "$VoucharData.ClientRef2",
          Ref: "$VoucharData.Ref",
        },
      },
    ],
    { allowDiskUse: true },
  )
  .toArray();

const our = await loadKnockoffPoolLines(ids);
const ourSet = new Set(
  our.map((r) => `${r.voucherNumber}|${r.clientId}|${r.openCredit}`),
);

const candidates = [];
for (const row of vouchers) {
  const clientId = text(row.Client);
  if (!allowed.has(clientId)) continue;
  const name = byId.get(clientId) || "";
  if (!name) continue;
  const open = leftoverOf(row);
  if (open <= 0) continue;
  const key = `${text(row.VoucherNumber)}|${clientId}|${open}`;
  if (ourSet.has(key)) continue;

  const ref = text(row.ClientRef2);
  candidates.push({
    voucherNumber: text(row.VoucherNumber),
    voucherType: text(row.VoucherType),
    clientId,
    clientName: name,
    open,
    ref,
    isAdvance: isAdvance(ref),
    hasComma: ref.includes(","),
  });
}

candidates.sort((a, b) => b.open - a.open);

// Find combo of 6 that sum to ~1020010
const target = 1020010;
const top = candidates.slice(0, 40);
let combo = null;
for (let i = 0; i < top.length; i++) {
  for (let j = i + 1; j < top.length; j++) {
    for (let k = j + 1; k < top.length; k++) {
      for (let l = k + 1; l < top.length; l++) {
        for (let m = l + 1; m < top.length; m++) {
          for (let n = m + 1; n < top.length; n++) {
            const rows = [top[i], top[j], top[k], top[l], top[m], top[n]];
            const sum = Number(rows.reduce((s, r) => s + r.open, 0).toFixed(2));
            if (Math.abs(sum - target) < 0.02) {
              combo = rows;
              break;
            }
          }
          if (combo) break;
        }
        if (combo) break;
      }
      if (combo) break;
    }
    if (combo) break;
  }
  if (combo) break;
}

console.log(
  JSON.stringify(
    {
      ourCount: our.length,
      droppedNamedLeftover: candidates.length,
      droppedCredit: Number(
        candidates.reduce((s, r) => s + r.open, 0).toFixed(2),
      ),
      topDropped: top.slice(0, 15),
      combo6: combo,
      advanceDropped: candidates.filter((c) => c.isAdvance).length,
    },
    null,
    2,
  ),
);

await mongoose.disconnect();
