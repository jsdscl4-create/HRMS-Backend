import mongoose from "mongoose";
import {
  HEAD_OFFICE_STORE_ID,
} from "../../../../constants/PeriodActivity.constants.js";
import { Voucher } from "../../../../model/voucher.model.js";
import { Store } from "../../../setups/userSetups/store/store.model.js";
import { voucherDateRange } from "../clientLedger/clientLedger.repository.js";
import {
  AccountSummaryRepository,
  toMatchIds,
} from "../accountSummary/accountSummary.repository.js";
import { voucherAmountExpr } from "../../../../utils/voucherAmount.js";

const AGG = { allowDiskUse: true };

const agg = (Model, pipeline) =>
  Model.collection.aggregate(pipeline, AGG).toArray();

const toAmountExpr = (fieldPath) => voucherAmountExpr({
      $replaceAll: {
        input: { $toString: { $ifNull: [fieldPath, "0"] } },
        find: ",",
        replacement: "",
      },
    });

const voucherDateKey = {
  $cond: [
    { $eq: [{ $type: "$VoucherDate" }, "date"] },
    { $dateToString: { format: "%Y-%m-%d", date: "$VoucherDate" } },
    { $substrBytes: [{ $toString: { $ifNull: ["$VoucherDate", ""] } }, 0, 10] },
  ],
};

/** store blank / 0 / null / none → "none" (Head Office). */
const storeKeyExpr = {
  $let: {
    vars: {
      raw: {
        $toString: {
          $ifNull: [
            "$VoucharData.store",
            { $ifNull: ["$VoucharData.Store", ""] },
          ],
        },
      },
    },
    in: {
      $cond: [
        {
          $or: [
            { $eq: ["$$raw", ""] },
            { $eq: ["$$raw", "0"] },
            { $eq: ["$$raw", "null"] },
            { $eq: ["$$raw", "undefined"] },
            { $eq: ["$$raw", "none"] },
          ],
        },
        HEAD_OFFICE_STORE_ID,
        "$$raw",
      ],
    },
  },
};

/**
 * Calendar month 0–11 from YYYY-MM-DD; invalid → null (legacy skips bucket).
 * Fiscal index = (calMonth - 6 + 12) % 12  → Jul=0 … Jun=11.
 */
const fiscalMonthExpr = {
  $let: {
    vars: {
      dayKey: "$voucherDateKey",
    },
    in: {
      $cond: [
        {
          $regexMatch: {
            input: "$$dayKey",
            regex: "^\\d{4}-\\d{2}-\\d{2}",
          },
        },
        {
          $mod: [
            {
              $add: [
                {
                  $subtract: [
                    {
                      $subtract: [
                        {
                          $toInt: {
                            $substrBytes: ["$$dayKey", 5, 2],
                          },
                        },
                        1,
                      ],
                    },
                    6,
                  ],
                },
                12,
              ],
            },
            12,
          ],
        },
        null,
      ],
    },
  },
};

export class PeriodActivityRepository extends AccountSummaryRepository {
  async findStores() {
    return Store.find({ softDelete: mongoose.trusted({ $ne: true }) })
      .select({ StoreName: 1 })
      .lean();
  }

  /**
   * Period-only SUM Debit/Credit by Account + store + fiscal month.
   * Skips opening/before; drops zero Dr/Cr lines; skips invalid dates.
   */
  async sumByAccountStoreMonth({
    from,
    to,
    accountIds = [],
    storeIds = [],
  }) {
    if (!from || !to || from > to) return [];
    const accountMatchIds = toMatchIds(accountIds);
    if (!accountMatchIds.length) return [];

    const pipeline = [
      {
        $match: {
          ...voucherDateRange(from, to),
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
          voucherDateKey,
        },
      },
      { $unwind: "$VoucharData" },
      { $match: { "VoucharData.Account": { $in: accountMatchIds } } },
      {
        $addFields: {
          lineDebit: toAmountExpr("$VoucharData.Debit"),
          lineCredit: toAmountExpr("$VoucharData.Credit"),
          storeKey: storeKeyExpr,
          fiscalMonth: fiscalMonthExpr,
        },
      },
      {
        $match: {
          $expr: {
            $or: [
              { $ne: ["$lineDebit", 0] },
              { $ne: ["$lineCredit", 0] },
            ],
          },
          fiscalMonth: { $ne: null },
        },
      },
    ];

    if (storeIds.length) {
      const normalized = storeIds.map((id) => {
        const s = String(id || "").trim();
        if (!s || s === "0" || s === "null" || s === "undefined" || s === "none") {
          return HEAD_OFFICE_STORE_ID;
        }
        return s;
      });
      pipeline.push({ $match: { storeKey: { $in: normalized } } });
    }

    pipeline.push({
      $group: {
        _id: {
          Account: { $toString: "$VoucharData.Account" },
          store: "$storeKey",
          fiscalMonth: "$fiscalMonth",
        },
        Debit: { $sum: "$lineDebit" },
        Credit: { $sum: "$lineCredit" },
      },
    });

    return agg(Voucher, pipeline);
  }
}

export { toMatchIds };
