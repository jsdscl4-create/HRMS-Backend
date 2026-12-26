import mongoose from "mongoose";
import { Voucher } from "../../../../model/voucher.model.js";
import { notDeleted } from "../../../../utils/notDeleted.js";
import { ChartOfAccount } from "../../../setups/accountSetups/chartOfAccount/chartOfAccount.model.js";
import { AccountOpening } from "../../../setups/openings/accountOpening/accountOpening.model.js";
import { OpeningInventory } from "../../../setups/openings/openingInventory/openingInventory.model.js";
import { voucherDateRange } from "../clientLedger/clientLedger.repository.js";
import { postedVoucherMatch } from "../../../../utils/postedVoucherMatch.js";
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

const inCodeRange = (code, fromCode, toCode) => {
  const c = String(code || "");
  if (!fromCode && !toCode) return true;
  if (fromCode && toCode) {
    const prefixLen = Math.min(fromCode.length, toCode.length, c.length || fromCode.length);
    const codePrefix = c.substring(0, prefixLen);
    return (
      codePrefix >= fromCode.substring(0, prefixLen) &&
      codePrefix <= toCode.substring(0, prefixLen)
    );
  }
  if (fromCode) {
    const prefixLen = Math.min(fromCode.length, c.length || fromCode.length);
    return c.substring(0, prefixLen) >= fromCode.substring(0, prefixLen);
  }
  const prefixLen = Math.min(toCode.length, c.length || toCode.length);
  return c.substring(0, prefixLen) <= toCode.substring(0, prefixLen);
};

let indexesReady = false;

export class AccountSummaryRepository {
  async ensureIndexes() {
    if (indexesReady) return;
    try {
      await Promise.all([
        Voucher.collection.createIndex({ VoucherDate: 1 }),
        Voucher.collection.createIndex({
          VoucherDate: 1,
          "VoucharData.Account": 1,
        }),
        AccountOpening.collection.createIndex({ DateStart: 1, DateEnd: 1 }),
        ChartOfAccount.collection.createIndex({ Stage: 1, AccountCode: 1 }),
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
   * Chart accounts by Stage + From/To AccountCode prefix (legacy Account Summary).
   */
  async findAccounts({
    stageNumber = "",
    fromAccountCode = "",
    toAccountCode = "",
  }) {
    const filter = {
      isActive: mongoose.trusted({ $ne: false }),
      ...notDeleted,
    };
    if (stageNumber) filter.Stage = String(stageNumber);

    const accounts = await ChartOfAccount.find(filter)
      .select({ AccountCode: 1, AccountName: 1, Stage: 1 })
      .lean();

    const fromCode = String(fromAccountCode || "").trim();
    const toCode = String(toAccountCode || "").trim();

    const filtered = accounts.filter((acc) =>
      inCodeRange(acc.AccountCode, fromCode, toCode),
    );

    filtered.sort((a, b) => {
      const numA = parseFloat(a.AccountCode) || 0;
      const numB = parseFloat(b.AccountCode) || 0;
      return numA - numB;
    });

    return filtered;
  }

  async findAccountsForSelect(stageNumber = "") {
    const filter = {
      isActive: mongoose.trusted({ $ne: false }),
      ...notDeleted,
    };
    if (stageNumber) filter.Stage = String(stageNumber);

    const accounts = await ChartOfAccount.find(filter)
      .select({ AccountCode: 1, AccountName: 1, Stage: 1 })
      .lean();

    accounts.sort((a, b) => {
      const numA = parseFloat(a.AccountCode) || 0;
      const numB = parseFloat(b.AccountCode) || 0;
      return numA - numB;
    });
    return accounts;
  }

  /**
   * Period or before SUM Debit/Credit by Account (no detail lines).
   * Same voucher date + Account match rules as GernalLager / General Ledger.
   */
  async sumByAccount({ from, to, accountIds = [], storeIds = [] }) {
    if (!from || !to || from > to) return [];
    const accountMatchIds = toMatchIds(accountIds);
    if (!accountMatchIds.length) return [];

    const pipeline = [
      {
        $match: {
          ...voucherDateRange(from, to),
          ...postedVoucherMatch(),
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
      { $unwind: "$VoucharData" },
      { $match: { "VoucharData.Account": { $in: accountMatchIds } } },
    ];

    if (storeIds.length) {
      pipeline.push({
        $match: {
          $expr: {
            $in: [
              {
                $toString: {
                  $ifNull: [
                    "$VoucharData.store",
                    { $ifNull: ["$VoucharData.Store", "0"] },
                  ],
                },
              },
              storeIds.map(String),
            ],
          },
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

export { inCodeRange, toMatchIds };
