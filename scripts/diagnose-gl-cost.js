import "dotenv/config";
import mongoose from "mongoose";
import { Voucher } from "../src/model/voucher.model.js";
import { Administrative } from "../src/modules/setups/accountSetups/administrative/administrative.model.js";
import { resolveAdminAccountId } from "../src/utils/administrativeAccounts.js";

const START = "2026-07-01";
const END = "2026-12-18";

await mongoose.connect(process.env.MONGO_URI);

const admin = await Administrative.findOne().lean();
const fg = resolveAdminAccountId(admin, "finishedGoods");
const cogs = resolveAdminAccountId(admin, "costOfGoodsSold");
console.log({ fg, cogs });

const dateFilter = {
  VoucherDate: {
    $gte: new Date(`${START}T00:00:00.000Z`),
    $lte: new Date(`${END}T23:59:59.999Z`),
  },
};

const byType = await Voucher.aggregate([
  { $match: { ...dateFilter, VoucherType: { $in: ["Co", "DCV", "CoR", "RSO"] } } },
  {
    $group: {
      _id: "$VoucherType",
      count: { $sum: 1 },
      sumDebit: { $sum: "$TotalDebit" },
      maxDebit: { $max: "$TotalDebit" },
    },
  },
]);
console.log("byType", byType);

const topDcv = await Voucher.find({ ...dateFilter, VoucherType: "DCV" })
  .sort({ TotalDebit: -1 })
  .limit(5)
  .select({ VoucherNumber: 1, TotalDebit: 1, VoucherDate: 1 })
  .lean();
console.log("top DCV", topDcv);

const topCo = await Voucher.find({ ...dateFilter, VoucherType: "Co" })
  .sort({ TotalDebit: -1 })
  .limit(5)
  .select({ VoucherNumber: 1, TotalDebit: 1, VoucherDate: 1 })
  .lean();
console.log("top Co", topCo);

// Fake-Co: voucherNo starts with Co but type not Co/CoR
const weird = await Voucher.find({
  ...dateFilter,
  VoucherNumber: { $regex: /^Co/i },
  VoucherType: { $nin: ["Co", "CoR", "COR"] },
})
  .limit(20)
  .select({ VoucherNumber: 1, VoucherType: 1, TotalDebit: 1 })
  .lean();
console.log("weird Co-prefix", weird);

// Sum of COGS account lines on Co/DCV only
const cogsLines = await Voucher.aggregate([
  {
    $match: {
      ...dateFilter,
      VoucherType: { $in: ["Co", "DCV", "RSO", "CoR"] },
    },
  },
  { $unwind: "$VoucharData" },
  {
    $match: {
      $expr: { $eq: [{ $toString: "$VoucharData.Account" }, String(cogs)] },
    },
  },
  {
    $group: {
      _id: "$VoucherType",
      debit: { $sum: "$VoucharData.Debit" },
      credit: { $sum: "$VoucharData.Credit" },
      n: { $sum: 1 },
    },
  },
]);
console.log("cogsLines", cogsLines);

await mongoose.disconnect();
