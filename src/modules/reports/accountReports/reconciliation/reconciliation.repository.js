import mongoose from "mongoose";
import { Voucher } from "../../../../model/voucher.model.js";
import { notDeleted } from "../../../../utils/notDeleted.js";
import { idMatchList } from "../../../../utils/objectId.js";
import { ChartOfAccount } from "../../../setups/accountSetups/chartOfAccount/chartOfAccount.model.js";
import { Administrative } from "../../../setups/accountSetups/administrative/administrative.model.js";
import { Store } from "../../../setups/userSetups/store/store.model.js";
import { voucherDateRange } from "../clientLedger/clientLedger.repository.js";
import { voucherAmountExpr } from "../../../../utils/voucherAmount.js";

const AGG = { allowDiskUse: true };

const agg = (Model, pipeline) =>
  Model.collection.aggregate(pipeline, AGG).toArray();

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

const toAmountExpr = (fieldPath) => voucherAmountExpr({
      $replaceAll: {
        input: { $toString: { $ifNull: [fieldPath, "0"] } },
        find: ",",
        replacement: "",
      },
    });

export const normalizeStoreId = (value) => {
  const s = value == null ? "" : String(value).trim();
  if (!s || s === "0" || s === "null" || s === "undefined") return "0";
  return s;
};

export class ReconciliationRepository {
  async ensureIndexes() {
    try {
      await Voucher.collection.createIndex(
        { VoucherDate: 1, "VoucharData.Account": 1 },
        { background: true, name: "reconciliation_date_account" },
      );
    } catch {
      /* best-effort */
    }
  }

  async findAdministrative() {
    return Administrative.findOne({})
      .select({ unclaimedAccount: 1, UnclaimedAc: 1 })
      .lean();
  }

  async findAccountById(accountId) {
    const ids = toMatchIds([accountId]);
    if (!ids.length) return null;
    return ChartOfAccount.collection.findOne(
      { _id: { $in: ids } },
      { projection: { AccountCode: 1, AccountName: 1, Stage: 1 } },
    );
  }

  /**
   * Period voucher lines for one COA account (own Debit/Credit only).
   * No Opening / VoucherBefore aggregates.
   */
  async findPeriodLines({ startDate, endDate, accountId }) {
    if (!startDate || !endDate || startDate > endDate) return [];
    const accountMatchIds = toMatchIds([accountId]);
    if (!accountMatchIds.length) return [];

    const pipeline = [
      {
        $match: {
          ...voucherDateRange(startDate, endDate),
          "VoucharData.Account": { $in: accountMatchIds },
        },
      },
      {
        $addFields: {
          VoucharData: {
            $filter: {
              input: "$VoucharData",
              as: "vd",
              cond: { $in: ["$$vd.Account", accountMatchIds] },
            },
          },
        },
      },
      { $unwind: { path: "$VoucharData", includeArrayIndex: "lineIndex" } },
      {
        $match: {
          "VoucharData.Account": { $in: accountMatchIds },
        },
      },
      {
        $project: {
          voucherId: { $toString: "$_id" },
          voucherNo: { $ifNull: ["$VoucherNumber", ""] },
          voucherType: { $ifNull: ["$VoucherType", ""] },
          date: "$VoucherDate",
          Debit: toAmountExpr("$VoucharData.Debit"),
          Credit: toAmountExpr("$VoucharData.Credit"),
          Narration: { $ifNull: ["$VoucharData.Narration", ""] },
          storeRaw: {
            $ifNull: ["$VoucharData.store", { $ifNull: ["$VoucharData.Store", "0"] }],
          },
          Cheque: {
            $ifNull: [
              "$VoucharData.ChequeNo",
              {
                $ifNull: [
                  "$VoucharData.Cheque",
                  {
                    $ifNull: [
                      "$VoucharData.ChqNumber",
                      { $ifNull: ["$ChequeNumber", { $ifNull: ["$Cheque", ""] }] },
                    ],
                  },
                ],
              },
            ],
          },
          Ref: {
            $ifNull: [
              "$VoucharData.RefNo",
              {
                $ifNull: [
                  "$VoucharData.Ref",
                  { $ifNull: ["$VoucharData.ClientRef2", ""] },
                ],
              },
            ],
          },
          lineIndex: 1,
        },
      },
      { $sort: { date: 1, voucherNo: 1, lineIndex: 1 } },
    ];

    return agg(Voucher, pipeline);
  }

  async findStoresByIds(storeIds = []) {
    const realIds = storeIds.filter((id) => id && id !== "0");
    const oids = idMatchList(realIds);
    if (!oids.length) return [];
    return Store.find({ _id: { $in: oids }, ...notDeleted })
      .select({ StoreName: 1 })
      .lean();
  }
}

export const reconciliationRepository = new ReconciliationRepository();
