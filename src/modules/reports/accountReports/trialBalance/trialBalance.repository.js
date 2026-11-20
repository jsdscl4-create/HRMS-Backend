import mongoose from "mongoose";
import { Voucher } from "../../../../model/voucher.model.js";
import { notDeleted } from "../../../../utils/notDeleted.js";
import { ChartOfAccount } from "../../../setups/accountSetups/chartOfAccount/chartOfAccount.model.js";
import { AccountOpening } from "../../../setups/openings/accountOpening/accountOpening.model.js";
import { voucherDateRange } from "../clientLedger/clientLedger.repository.js";

const AGG = { allowDiskUse: true };

const agg = (Model, pipeline) =>
  Model.collection.aggregate(pipeline, AGG).toArray();

const toAmountExpr = (fieldPath) => ({
  $convert: {
    input: {
      $replaceAll: {
        input: { $toString: { $ifNull: [fieldPath, "0"] } },
        find: ",",
        replacement: "",
      },
    },
    to: "double",
    onError: 0,
    onNull: 0,
  },
});

const storeExpr = {
  $toString: {
    $ifNull: ["$VoucharData.store", { $ifNull: ["$VoucharData.Store", "0"] }],
  },
};

export class TrialBalanceRepository {
  async findOpeningForStart(startDate) {
    const day = String(startDate || "").trim();
    if (!day) return null;
    return AccountOpening.findOne({
      DateStart: mongoose.trusted({ $lte: day }),
      DateEnd: mongoose.trusted({ $gte: day }),
      ...notDeleted,
    })
      .select({ DateStart: 1, DateEnd: 1, AccountsData: 1 })
      .lean();
  }

  async findChartAccounts() {
    return ChartOfAccount.find({
      ...notDeleted,
      isActive: mongoose.trusted({ $ne: false }),
    })
      .select({
        AccountCode: 1,
        AccountName: 1,
        Stage: 1,
        Stage1: 1,
        Stage2: 1,
        Stage3: 1,
        masterCode: 1,
      })
      .lean();
  }

  async sumByAccount({ from, to, storeIds = [] }) {
    if (!from || !to || from > to) return [];

    const pipeline = [
      { $match: voucherDateRange(from, to) },
      { $unwind: "$VoucharData" },
      {
        $match: {
          "VoucharData.Account": { $nin: [null, ""] },
        },
      },
    ];

    if (storeIds.length) {
      pipeline.push({
        $match: {
          $expr: { $in: [storeExpr, storeIds.map(String)] },
        },
      });
    }

    pipeline.push({
      $group: {
        _id: { $toString: "$VoucharData.Account" },
        Debit: { $sum: toAmountExpr("$VoucharData.Debit") },
        Credit: { $sum: toAmountExpr("$VoucharData.Credit") },
      },
    });

    return agg(Voucher, pipeline);
  }
}
