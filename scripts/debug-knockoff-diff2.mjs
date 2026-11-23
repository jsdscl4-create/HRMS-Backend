/**
 * Compare keep sets: advance/SR always-kept vs invoice-tagged kept.
 * Also dump largest openCredit lines to spot the 1,020,010 gap.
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
const { oidList } = await import("../src/utils/reportLookups.js");

const toAmount = (value) => {
  const number = Number(String(value ?? 0).replace(/,/g, ""));
  return Number.isFinite(number) ? number : 0;
};
const leftoverOf = (line) =>
  Math.max(0, Number((toAmount(line?.Credit) - toAmount(line?.Remain)).toFixed(2)));

const distributors = await Distributor.collection
  .find({ softDelete: { $ne: true } }, { projection: { _id: 1 } })
  .toArray();
const ids = distributors.map((d) => String(d._id));
const values = oidList(ids);
const idSet = new Set(ids);

// Raw leftover > 1 lines for distributors (no strict invoice filter)
const unused = (as) => ({
  $subtract: [
    { $convert: { input: { $ifNull: [`${as}.Credit`, 0] }, to: "double", onError: 0, onNull: 0 } },
    { $convert: { input: { $ifNull: [`${as}.Remain`, 0] }, to: "double", onError: 0, onNull: 0 } },
  ],
});

const raw = await Voucher.collection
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
        },
      },
    ],
    { allowDiskUse: true },
  )
  .toArray();

const rows = raw
  .filter((r) => idSet.has(String(r.Client || "")))
  .map((r) => ({
    voucherNumber: r.VoucherNumber,
    voucherType: r.VoucherType,
    clientId: String(r.Client || ""),
    open: leftoverOf(r),
    credit: toAmount(r.Credit),
    remain: toAmount(r.Remain),
    ref: String(r.ClientRef2 || "").trim(),
  }))
  .filter((r) => r.open > 0);

const sum = (list) => Number(list.reduce((a, r) => a + r.open, 0).toFixed(2));

const byOpenDesc = [...rows].sort((a, b) => b.open - a.open);

console.log(
  JSON.stringify(
    {
      rawLeftoverLines: rows.length,
      rawLeftoverCredit: sum(rows),
      target: { n: 384, credit: 20302765.88 },
      ourPool: { n: 378, credit: 19282755.88 },
      topOpens: byOpenDesc.slice(0, 15),
      // Lines that sum near the gap 1020010
      nearGap: byOpenDesc.filter((r) => r.open >= 900000 && r.open <= 1100000),
    },
    null,
    2,
  ),
);

await mongoose.disconnect();
