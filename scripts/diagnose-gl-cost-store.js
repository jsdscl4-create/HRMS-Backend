import "dotenv/config";
import mongoose from "mongoose";
import { Voucher } from "../src/model/voucher.model.js";
import { Administrative } from "../src/modules/setups/accountSetups/administrative/administrative.model.js";
import { resolveAdminAccountId } from "../src/utils/administrativeAccounts.js";

const STORE = "6854ed7af31562c89609436d";
const START = new Date("2026-07-01T00:00:00.000Z");
const END = new Date("2026-12-18T23:59:59.999Z");

await mongoose.connect(process.env.MONGO_URI);
const admin = await Administrative.findOne().lean();
const cogs = String(resolveAdminAccountId(admin, "costOfGoodsSold"));
const oid = new mongoose.Types.ObjectId(STORE);

const rows = await Voucher.aggregate([
  {
    $match: {
      VoucherDate: { $gte: START, $lte: END },
      VoucherType: { $in: ["Co", "DCV", "RSO", "CoR"] },
    },
  },
  { $unwind: "$VoucharData" },
  {
    $match: {
      $expr: {
        $and: [
          { $eq: [{ $toString: "$VoucharData.Account" }, cogs] },
          {
            $or: [
              { $eq: [{ $toString: "$VoucharData.store" }, STORE] },
              { $eq: ["$VoucharData.store", oid] },
            ],
          },
        ],
      },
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
console.log("CBL01 COGS lines", rows);

const coSmall = await Voucher.countDocuments({
  VoucherDate: { $gte: START, $lte: END },
  VoucherType: "Co",
  TotalDebit: { $lte: 100000 },
});
const coHuge = await Voucher.countDocuments({
  VoucherDate: { $gte: START, $lte: END },
  VoucherType: "Co",
  TotalDebit: { $gt: 100000 },
});
console.log({ coSmall, coHuge, recentlyOkSample: 162 });

await mongoose.disconnect();
