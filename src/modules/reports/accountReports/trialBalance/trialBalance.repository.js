import mongoose from "mongoose";
import { Voucher } from "../../../../model/voucher.model.js";
import { notDeleted } from "../../../../utils/notDeleted.js";
import { ChartOfAccount } from "../../../setups/accountSetups/chartOfAccount/chartOfAccount.model.js";
import { AccountOpening } from "../../../setups/openings/accountOpening/accountOpening.model.js";
import { voucherDateRange } from "../clientLedger/clientLedger.repository.js";
import { postedVoucherMatch } from "../../../../utils/postedVoucherMatch.js";

const AGG = { allowDiskUse: true };

const agg = (Model, pipeline) =>
  Model.collection.aggregate(pipeline, AGG).toArray();

/**
 * Fast amount → double. replaceAll only for string values (comma legacy);
 * ints/doubles skip $toString/$replaceAll on every line.
 */
const toAmountExpr = (fieldPath) => ({
  $convert: {
    input: {
      $cond: {
        if: { $eq: [{ $type: fieldPath }, "string"] },
        then: {
          $replaceAll: {
            input: fieldPath,
            find: ",",
            replacement: "",
          },
        },
        else: fieldPath,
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

const voucherDayExpr = {
  $substrBytes: [{ $toString: { $ifNull: ["$VoucherDate", ""] } }, 0, 10],
};

const baseMatch = (from, to) => ({
  softDelete: { $ne: true },
  ...postedVoucherMatch(),
  ...voucherDateRange(from, to),
});

const pushStoreFilter = (pipeline, storeIds = []) => {
  if (!storeIds.length) return;
  pipeline.push({
    $match: {
      $expr: { $in: [storeExpr, storeIds.map(String)] },
    },
  });
};

const mapAggRows = (rows = []) =>
  (rows || []).map((row) => ({
    _id: String(row._id ?? ""),
    Debit: Number(row.Debit) || 0,
    Credit: Number(row.Credit) || 0,
  }));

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

  /**
   * Stage-3 parents are needed for Stage-4 group labels — load 3+4 when stage=4.
   */
  async findChartAccounts({ stage = "" } = {}) {
    const stageKey = String(stage || "")
      .replace(/^Stage/i, "")
      .trim();
    const filter = {
      ...notDeleted,
      isActive: mongoose.trusted({ $ne: false }),
    };
    if (stageKey && stageKey !== "0" && stageKey.toLowerCase() !== "all") {
      if (stageKey === "4") {
        filter.Stage = mongoose.trusted({ $in: ["3", "4", 3, 4] });
      } else {
        filter.Stage = mongoose.trusted({
          $in: [stageKey, Number(stageKey), "3", 3],
        });
      }
    }

    return ChartOfAccount.find(filter)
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
      { $match: baseMatch(from, to) },
      { $unwind: "$VoucharData" },
      {
        $match: {
          "VoucharData.Account": { $nin: [null, ""] },
        },
      },
    ];
    pushStoreFilter(pipeline, storeIds);
    pipeline.push({
      $group: {
        // Unify ObjectId + hex-string Account refs (legacy mix).
        _id: { $toString: "$VoucharData.Account" },
        Debit: { $sum: toAmountExpr("$VoucharData.Debit") },
        Credit: { $sum: toAmountExpr("$VoucharData.Credit") },
      },
    });

    return mapAggRows(await agg(Voucher, pipeline));
  }

  /**
   * One voucher pass for [from, to], split into before (< splitOn) and period (>= splitOn).
   */
  async sumSplitByDate({ from, splitOn, to, storeIds = [] }) {
    if (!from || !to || from > to || !splitOn) {
      return { before: [], period: [] };
    }

    const pipeline = [
      { $match: baseMatch(from, to) },
      { $addFields: { _voucherDay: voucherDayExpr } },
      { $unwind: "$VoucharData" },
      {
        $match: {
          "VoucharData.Account": { $nin: [null, ""] },
        },
      },
    ];
    pushStoreFilter(pipeline, storeIds);
    pipeline.push({
      $group: {
        _id: {
          Account: { $toString: "$VoucharData.Account" },
          bucket: {
            $cond: [
              { $lt: ["$_voucherDay", String(splitOn)] },
              "before",
              "period",
            ],
          },
        },
        Debit: { $sum: toAmountExpr("$VoucharData.Debit") },
        Credit: { $sum: toAmountExpr("$VoucharData.Credit") },
      },
    });

    const rows = await agg(Voucher, pipeline);
    const before = [];
    const period = [];
    for (const row of rows) {
      const mapped = {
        _id: String(row?._id?.Account ?? ""),
        Debit: Number(row.Debit) || 0,
        Credit: Number(row.Credit) || 0,
      };
      if (!mapped._id) continue;
      if (row?._id?.bucket === "before") before.push(mapped);
      else period.push(mapped);
    }
    return { before, period };
  }
}
