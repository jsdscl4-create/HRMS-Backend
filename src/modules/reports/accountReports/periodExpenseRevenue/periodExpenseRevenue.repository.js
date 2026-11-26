import mongoose from "mongoose";
import { Voucher } from "../../../../model/voucher.model.js";
import { notDeleted } from "../../../../utils/notDeleted.js";
import { ChartOfAccount } from "../../../setups/accountSetups/chartOfAccount/chartOfAccount.model.js";
import { OpeningInventory } from "../../../setups/openings/openingInventory/openingInventory.model.js";
import { Store } from "../../../setups/userSetups/store/store.model.js";
import { voucherDateRange } from "../clientLedger/clientLedger.repository.js";
import { toMatchIds } from "../accountSummary/accountSummary.repository.js";

const AGG = { allowDiskUse: true };

let indexesReady = false;

export class PeriodExpenseRevenueRepository {
  async ensureIndexes() {
    if (indexesReady) return;
    try {
      await Promise.all([
        Voucher.collection.createIndex({ VoucherDate: 1 }),
        Voucher.collection.createIndex({
          VoucherDate: 1,
          "VoucharData.Account": 1,
        }),
        ChartOfAccount.collection.createIndex({ AccountCode: 1, Stage: 1 }),
      ]);
    } catch {
      // Index create may race.
    }
    indexesReady = true;
  }

  async findYears() {
    return OpeningInventory.find({
      softDelete: mongoose.trusted({ $ne: true }),
    })
      .select("DateStart DateEnd Status")
      .sort({ _id: -1 })
      .lean();
  }

  async findAccounts() {
    return ChartOfAccount.find({
      isActive: mongoose.trusted({ $ne: false }),
      ...notDeleted,
    })
      .select({ AccountCode: 1, AccountName: 1, Stage: 1, Stage3: 1 })
      .lean();
  }

  async findStores() {
    return Store.find({ softDelete: mongoose.trusted({ $ne: true }) })
      .select({ StoreName: 1 })
      .lean();
  }

  /**
   * Period-only SUM by Account + store + fiscal month.
   * Fiscal: ((monthInt 1-12 + 5) % 12) → Jul=0 … Jun=11 (legacy formula).
   */
  async aggregateLedger(startDate, endDate, accountIds = []) {
    if (!accountIds.length) return [];
    const accountMatchIds = toMatchIds(accountIds);
    if (!accountMatchIds.length) return [];

    const voucherDateKey = {
      $cond: [
        { $eq: [{ $type: "$VoucherDate" }, "date"] },
        { $dateToString: { format: "%Y-%m-%d", date: "$VoucherDate" } },
        { $substrBytes: [{ $toString: { $ifNull: ["$VoucherDate", ""] } }, 0, 10] },
      ],
    };

    return Voucher.collection
      .aggregate(
        [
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
              voucherDateKey,
            },
          },
          { $unwind: "$VoucharData" },
          { $match: { "VoucharData.Account": { $in: accountMatchIds } } },
          {
            $project: {
              _id: 0,
              Account: { $toString: "$VoucharData.Account" },
              Debit: {
                $convert: {
                  input: {
                    $replaceAll: {
                      input: {
                        $toString: { $ifNull: ["$VoucharData.Debit", "0"] },
                      },
                      find: ",",
                      replacement: "",
                    },
                  },
                  to: "double",
                  onError: 0,
                  onNull: 0,
                },
              },
              Credit: {
                $convert: {
                  input: {
                    $replaceAll: {
                      input: {
                        $toString: { $ifNull: ["$VoucharData.Credit", "0"] },
                      },
                      find: ",",
                      replacement: "",
                    },
                  },
                  to: "double",
                  onError: 0,
                  onNull: 0,
                },
              },
              store: {
                $let: {
                  vars: {
                    raw: {
                      $ifNull: [
                        "$VoucharData.store",
                        { $ifNull: ["$VoucharData.Store", "0"] },
                      ],
                    },
                  },
                  in: {
                    $let: {
                      vars: { s: { $toString: { $ifNull: ["$$raw", "0"] } } },
                      in: {
                        $cond: {
                          if: {
                            $or: [
                              { $eq: ["$$s", ""] },
                              { $eq: ["$$s", "0"] },
                              { $eq: ["$$s", "null"] },
                              { $eq: ["$$s", "undefined"] },
                              { $eq: ["$$s", "none"] },
                            ],
                          },
                          then: "0",
                          else: "$$s",
                        },
                      },
                    },
                  },
                },
              },
              fiscalMonth: {
                $cond: {
                  if: {
                    $regexMatch: {
                      input: "$voucherDateKey",
                      regex: "^\\d{4}-\\d{2}-\\d{2}",
                    },
                  },
                  then: {
                    $mod: [
                      {
                        $add: [
                          {
                            $toInt: {
                              $substrBytes: ["$voucherDateKey", 5, 2],
                            },
                          },
                          5,
                        ],
                      },
                      12,
                    ],
                  },
                  else: -1,
                },
              },
            },
          },
          { $match: { fiscalMonth: { $gte: 0, $lte: 11 } } },
          {
            $group: {
              _id: {
                Account: "$Account",
                store: "$store",
                m: "$fiscalMonth",
              },
              Debit: { $sum: "$Debit" },
              Credit: { $sum: "$Credit" },
            },
          },
        ],
        AGG,
      )
      .toArray();
  }
}
