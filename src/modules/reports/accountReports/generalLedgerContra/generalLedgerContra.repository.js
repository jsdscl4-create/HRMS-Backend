import mongoose from "mongoose";
import { Voucher } from "../../../../model/voucher.model.js";
import { ChartOfAccount } from "../../../setups/accountSetups/chartOfAccount/chartOfAccount.model.js";
import { voucherAmountExpr } from "../../../../utils/voucherAmount.js";
import { idMatchList } from "../../../../utils/objectId.js";
import { notDeleted } from "../../../../utils/notDeleted.js";

const AGG = { allowDiskUse: true };

const agg = (pipeline) => Voucher.collection.aggregate(pipeline, AGG).toArray();

const toMatchIds = (ids = []) => {
  const out = [];
  for (const id of ids) {
    const str = String(id || "").trim();
    if (!str) continue;
    out.push(str);
    if (mongoose.Types.ObjectId.isValid(str)) {
      try {
        out.push(new mongoose.Types.ObjectId(str));
      } catch {
        /* skip */
      }
    }
  }
  return out;
};

const toAmountExpr = (fieldPath) =>
  voucherAmountExpr({
    $replaceAll: {
      input: { $toString: { $ifNull: [fieldPath, "0"] } },
      find: ",",
      replacement: "",
    },
  });

const isBlankStore = (fieldPath) => ({
  $or: [
    { $eq: [{ $ifNull: [fieldPath, null] }, null] },
    { $eq: [fieldPath, ""] },
    { $eq: [fieldPath, 0] },
    { $eq: [{ $toString: { $ifNull: [fieldPath, ""] } }, ""] },
    { $eq: [{ $toString: { $ifNull: [fieldPath, ""] } }, "0"] },
    { $eq: [{ $toString: { $ifNull: [fieldPath, ""] } }, "null"] },
    { $eq: [{ $toString: { $ifNull: [fieldPath, ""] } }, "undefined"] },
  ],
});

const storeExpr = {
  $let: {
    vars: {
      picked: {
        $cond: {
          if: isBlankStore("$VoucharData.store"),
          then: {
            $cond: {
              if: isBlankStore("$VoucharData.Store"),
              then: "0",
              else: "$VoucharData.Store",
            },
          },
          else: "$VoucharData.store",
        },
      },
    },
    in: {
      $let: {
        vars: {
          asStr: { $toString: { $ifNull: ["$$picked", "0"] } },
        },
        in: {
          $cond: {
            if: {
              $or: [
                { $eq: ["$$asStr", ""] },
                { $eq: ["$$asStr", "0"] },
                { $eq: ["$$asStr", "null"] },
                { $eq: ["$$asStr", "undefined"] },
              ],
            },
            then: "0",
            else: "$$asStr",
          },
        },
      },
    },
  },
};

const voucherDateKey = {
  $substrBytes: [{ $toString: { $ifNull: ["$VoucherDate", ""] } }, 0, 10],
};

const matchVoucherDateDayStages = (fromDay, toDay) => [
  { $addFields: { _voucherDay: voucherDateKey } },
  {
    $match: {
      _voucherDay: { $gte: String(fromDay), $lte: String(toDay) },
    },
  },
];

const voucherDateRangeClause = (fromDay, toDay) => {
  const from = String(fromDay || "").trim();
  const to = String(toDay || "").trim();
  if (!from || !to) return null;
  const fromDate = new Date(`${from}T00:00:00.000Z`);
  const toDate = new Date(`${to}T23:59:59.999Z`);
  if (Number.isNaN(fromDate.getTime()) || Number.isNaN(toDate.getTime())) {
    return null;
  }
  return {
    $or: [
      { VoucherDate: { $gte: from, $lte: to } },
      { VoucherDate: { $gte: fromDate, $lte: toDate } },
    ],
  };
};

export class GeneralLedgerContraRepository {
  /**
   * Period lines for one account. Keeps every voucher line so contra
   * can be read from the full voucher, not the shrunk ledger set.
   */
  async findPeriodLines({ startDate, endDate, accountId, storeIds = [] }) {
    const account = String(accountId || "").trim();
    const accountMatchIds = toMatchIds([account]);
    if (!account || !accountMatchIds.length) return [];
    if (!startDate || !endDate || startDate > endDate) return [];

    const dateRange = voucherDateRangeClause(startDate, endDate);
    const pipeline = [
      {
        $match: {
          softDelete: { $ne: true },
          "VoucharData.Account": { $in: accountMatchIds },
          ...(dateRange || {}),
        },
      },
      ...matchVoucherDateDayStages(startDate, endDate),
      {
        $addFields: {
          allLines: {
            $map: {
              input: { $ifNull: ["$VoucharData", []] },
              as: "line",
              in: {
                Account: "$$line.Account",
                Debit: "$$line.Debit",
                Credit: "$$line.Credit",
              },
            },
          },
        },
      },
      { $unwind: { path: "$VoucharData", includeArrayIndex: "lineIndex" } },
      {
        $match: {
          $expr: { $eq: [{ $toString: "$VoucharData.Account" }, account] },
        },
      },
    ];

    if (storeIds.length) {
      const storeMatchIds = [...new Set(storeIds.map(String))];
      pipeline.push({
        $match: { $expr: { $in: [storeExpr, storeMatchIds] } },
      });
    }

    pipeline.push({
      $project: {
        _id: 1,
        id: "$_id",
        lineIndex: 1,
        allLines: 1,
        Account: { $toString: "$VoucharData.Account" },
        VoucherNumber: 1,
        VoucherType: 1,
        VoucherDate: "$_voucherDay",
        Credit: toAmountExpr("$VoucharData.Credit"),
        Debit: toAmountExpr("$VoucharData.Debit"),
        Type: { $literal: "Voucher" },
        Slip: "$VoucharData.Slip",
        store: storeExpr,
        Chq: "$VoucharData.Chq",
        ChqNumber: { $ifNull: ["$ChequeNumber", "$Cheque"] },
        Narration: { $ifNull: ["$VoucharData.Narration", ""] },
        Ref: { $ifNull: ["$VoucharData.Ref", ""] },
        InvoiceRef: { $ifNull: ["$VoucharData.InvoiceRef", ""] },
        ClientRef2: { $ifNull: ["$VoucharData.ClientRef2", ""] },
      },
    });

    return agg(pipeline);
  }

  async findChartAccountsByIds(ids = []) {
    const oids = idMatchList(ids);
    if (!oids.length) return [];
    return ChartOfAccount.find({ _id: { $in: oids } })
      .select({ AccountCode: 1, AccountName: 1 })
      .lean();
  }

  async findAccountById(accountId) {
    const oids = idMatchList([accountId]);
    if (!oids.length) return null;
    return ChartOfAccount.findOne({
      _id: { $in: oids },
      isActive: mongoose.trusted({ $ne: false }),
      ...notDeleted,
    })
      .select({ AccountCode: 1, AccountName: 1, Stage: 1 })
      .lean();
  }
}
