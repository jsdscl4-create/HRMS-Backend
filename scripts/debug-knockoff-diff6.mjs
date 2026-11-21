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
const { oidList } = await import("../src/utils/reportLookups.js");
const { loadKnockoffPoolLines } = await import(
  "../src/modules/reports/accountReports/clientAgingLedger/clientAgingLedger.knockoffPool.js"
);

const text = (v) => String(v ?? "").trim();
const toAmount = (v) => {
  const n = Number(String(v ?? 0).replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
};
const leftoverOf = (line) =>
  Math.max(0, Number((toAmount(line?.Credit) - toAmount(line?.Remain)).toFixed(2)));

const distributors = await Distributor.collection
  .find({}, { projection: { DistrbutorName: 1 } })
  .toArray();
const byId = new Map(
  distributors.map((d) => [String(d._id), text(d.DistrbutorName)]),
);
const ids = [...byId.keys()];
const values = oidList(ids);

const unused = (as) => ({
  $subtract: [
    { $convert: { input: { $ifNull: [`${as}.Credit`, 0] }, to: "double", onError: 0, onNull: 0 } },
    { $convert: { input: { $ifNull: [`${as}.Remain`, 0] }, to: "double", onError: 0, onNull: 0 } },
  ],
});

const rows = await Voucher.collection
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
                $in: [
                  { $toString: { $ifNull: ["$VoucharData.Client", ""] } },
                  ids,
                ],
              },
            ],
          },
        },
      },
      {
        $group: {
          _id: { $ifNull: ["$VoucharData.ClientRef2", ""] },
          n: { $sum: 1 },
          open: {
            $sum: {
              $subtract: [
                {
                  $convert: {
                    input: { $ifNull: ["$VoucharData.Credit", 0] },
                    to: "double",
                    onError: 0,
                    onNull: 0,
                  },
                },
                {
                  $convert: {
                    input: { $ifNull: ["$VoucharData.Remain", 0] },
                    to: "double",
                    onError: 0,
                    onNull: 0,
                  },
                },
              ],
            },
          },
        },
      },
      { $sort: { open: -1 } },
      { $limit: 80 },
    ],
    { allowDiskUse: true },
  )
  .toArray();

const SKIP = new Set(["", "Advance", "UnRealized", "undefined", "null"]);
const isAdvance = (ref) => {
  const key = text(ref);
  return SKIP.has(key) || /^(advance|unrealized)\b/i.test(key);
};

const classified = rows.map((r) => ({
  ref: r._id,
  n: r.n,
  open: Number(Number(r.open).toFixed(2)),
  isAdvance: isAdvance(r._id),
}));

const nearAdvance = classified.filter(
  (r) =>
    !r.isAdvance &&
    /adv|unreal|realize|pending|blank/i.test(String(r.ref || "")),
);

const our = await loadKnockoffPoolLines(ids);
const ourCredit = Number(
  our.reduce((s, r) => s + (Number(r.openCredit) || 0), 0).toFixed(2),
);

console.log(
  JSON.stringify(
    {
      our: { n: our.length, credit: ourCredit },
      target: { n: 384, credit: 20302765.88 },
      gap: {
        n: 384 - our.length,
        credit: Number((20302765.88 - ourCredit).toFixed(2)),
      },
      topRefs: classified.slice(0, 25),
      nearAdvance,
    },
    null,
    2,
  ),
);

await mongoose.disconnect();
