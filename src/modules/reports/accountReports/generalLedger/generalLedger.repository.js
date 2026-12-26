import mongoose from "mongoose";
import { Voucher } from "../../../../model/voucher.model.js";
import { notDeleted } from "../../../../utils/notDeleted.js";
import { idMatchList } from "../../../../utils/objectId.js";
import { postedVoucherMatch } from "../../../../utils/postedVoucherMatch.js";
import { ChartOfAccount } from "../../../setups/accountSetups/chartOfAccount/chartOfAccount.model.js";
import { AccountOpening } from "../../../setups/openings/accountOpening/accountOpening.model.js";
import { Store } from "../../../setups/userSetups/store/store.model.js";
import { PurchaseInvoice } from "../../../transactions/purchaseInovice/purchaseInvoice.model.js";
import { SalesInvoice } from "../../../transactions/saleInvoice/salesInvoice.model.js";
import {
  attachPrInvoiceRefs,
  collectPrPurchaseInvoiceNumbers,
  collectSlSalesInvoiceNumbers,
  isSlVoucher,
} from "./generalLedgerInvoiceRef.js";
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

/** Normalize line store → string id or "0" (Head Office / blank). */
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

/**
 * VoucherDate → YYYY-MM-DD.
 * Works for Date BSON ("2026-06-30T00:00:00.000Z") and string days.
 * Avoid $dateToString timezone (breaks on Mongo builds without tz data).
 */
const voucherDateKey = {
  $substrBytes: [{ $toString: { $ifNull: ["$VoucherDate", ""] } }, 0, 10],
};

/** Exact filter on normalized VoucherDate day (inclusive). */
const matchVoucherDateDayStages = (fromDay, toDay) => [
  { $addFields: { _voucherDay: voucherDateKey } },
  {
    $match: {
      _voucherDay: { $gte: String(fromDay), $lte: String(toDay) },
    },
  },
];

/**
 * Push VoucherDate into the first $match so { VoucherDate, Account } indexes apply.
 * Dates are mostly YYYY-MM-DD strings; a few rows are BSON Date — cover both.
 */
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

export const normalizeStoreId = (value) => {
  const s = value == null ? "" : String(value).trim();
  if (!s || s === "0" || s === "null" || s === "undefined") return "0";
  return s;
};

export class GeneralLedgerRepository {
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
   * Chart accounts for GL in optional From/To AccountCode prefix range.
   * stage: "4" (default detail), "3", "2", "1", or "0"/all → Stage 3+4
   * (Cash Balance etc. often Stage 3; Advance creditors Stage 4).
   */
  async findStage4Accounts({
    fromAccountCode = "",
    toAccountCode = "",
    accountIds = [],
    allowedAccountIds = null,
    stage = "4",
  }) {
    const stageKey = String(stage || "4")
      .replace(/^Stage/i, "")
      .trim();
    const filter = {
      // sanitizeFilter strips bare $ne → CastError "Invalid id (isActive)"
      isActive: mongoose.trusted({ $ne: false }),
      ...notDeleted,
    };
    if (!stageKey || stageKey === "0" || stageKey.toLowerCase() === "all") {
      // Stage All → include Stage 3+4 posting accounts (legacy Cash is often Stage 3).
      filter.Stage = mongoose.trusted({ $in: ["3", "4", 3, 4] });
    } else {
      filter.Stage = mongoose.trusted({ $in: [stageKey, Number(stageKey)] });
    }

    if (accountIds.length) {
      const oidIn = idMatchList(accountIds);
      if (!oidIn.length) return [];
      // sanitizeFilter requires trusted() for $in
      filter._id = mongoose.trusted({ $in: oidIn });
    }

    if (Array.isArray(allowedAccountIds)) {
      const allowed = idMatchList(allowedAccountIds);
      if (!allowed.length) return [];
      if (filter._id?.$in) {
        const allowedSet = new Set(allowed.map(String));
        const intersect = filter._id.$in.filter((id) =>
          allowedSet.has(String(id)),
        );
        if (!intersect.length) return [];
        filter._id = mongoose.trusted({ $in: intersect });
      } else {
        filter._id = mongoose.trusted({ $in: allowed });
      }
    }

    const fromCode = String(fromAccountCode || "").trim();
    const toCode = String(toAccountCode || "").trim();
    const exactCode = Boolean(fromCode && toCode && fromCode === toCode);

    // Exact From=To → filter in Mongo (avoids loading every Stage account).
    if (exactCode) {
      filter.AccountCode = fromCode;
    }

    const accounts = await ChartOfAccount.find(filter)
      .select({ AccountCode: 1, AccountName: 1, Stage: 1 })
      .lean();

    let filtered = accounts;
    if ((fromCode || toCode) && !exactCode) {
      filtered = accounts.filter((acc) => {
        const code = String(acc.AccountCode || "");
        if (fromCode && toCode) {
          const prefixLen = Math.min(
            fromCode.length,
            toCode.length,
            code.length,
          );
          const codePrefix = code.substring(0, prefixLen);
          return (
            codePrefix >= fromCode.substring(0, prefixLen) &&
            codePrefix <= toCode.substring(0, prefixLen)
          );
        }
        if (fromCode) {
          const prefixLen = Math.min(fromCode.length, code.length);
          return (
            code.substring(0, prefixLen) >= fromCode.substring(0, prefixLen)
          );
        }
        if (toCode) {
          const prefixLen = Math.min(toCode.length, code.length);
          return (
            code.substring(0, prefixLen) <= toCode.substring(0, prefixLen)
          );
        }
        return true;
      });
    }

    filtered.sort((a, b) => {
      const numA = parseFloat(a.AccountCode) || 0;
      const numB = parseFloat(b.AccountCode) || 0;
      return numA - numB;
    });

    return filtered;
  }

  async findStoresByIds(storeIds = []) {
    const realIds = storeIds.filter((id) => id && id !== "0");
    const oids = idMatchList(realIds);
    if (!oids.length) return [];
    return Store.find({ _id: { $in: oids }, ...notDeleted })
      .select({ StoreName: 1 })
      .lean();
  }

  /** Match Account whether stored as ObjectId or hex string. */
  #accountIdStrings(accountIds = []) {
    return [
      ...new Set(
        (accountIds || [])
          .map((id) => String(id?._id ?? id ?? "").trim())
          .filter(Boolean),
      ),
    ];
  }

  #shrinkLinesStage(accountIdStrings) {
    if (!accountIdStrings.length) return null;
    return {
      $addFields: {
        VoucharData: {
          $filter: {
            input: "$VoucharData",
            as: "vd",
            cond: {
              $in: [{ $toString: "$$vd.Account" }, accountIdStrings],
            },
          },
        },
      },
    };
  }

  async findPeriodLines({ startDate, endDate, accountIds, storeIds }) {
    if (!startDate || !endDate || startDate > endDate) return [];
    const accountIdStrings = this.#accountIdStrings(accountIds);
    const accountMatchIds = toMatchIds(accountIds);
    if (!accountIdStrings.length) return [];

    // GL shows posted vouchers only. Unpost must remove the voucher from GL.
    // Legacy posted rows store status "Post"; new rows store true.
    const dateRange = voucherDateRangeClause(startDate, endDate);
    const pipeline = [
      {
        $match: {
          softDelete: { $ne: true },
          ...postedVoucherMatch(),
          "VoucharData.Account": { $in: accountMatchIds },
          ...(dateRange || {}),
        },
      },
      ...matchVoucherDateDayStages(startDate, endDate),
    ];
    const shrink = this.#shrinkLinesStage(accountIdStrings);
    if (shrink) pipeline.push(shrink);
    pipeline.push({ $unwind: "$VoucharData" });
    pipeline.push({
      $match: {
        $expr: {
          $in: [{ $toString: "$VoucharData.Account" }, accountIdStrings],
        },
      },
    });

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
        Account: { $toString: "$VoucharData.Account" },
        VoucherNumber: 1,
        VoucherType: 1,
        status: 1,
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

    return agg(Voucher, pipeline);
  }

  async findBeforeSums({ from, to, accountIds, storeIds }) {
    if (!from || !to || from > to) return [];
    const accountIdStrings = this.#accountIdStrings(accountIds);
    const accountMatchIds = toMatchIds(accountIds);
    if (!accountIdStrings.length) return [];

    // Same as period lines: posted vouchers only.
    const dateRange = voucherDateRangeClause(from, to);
    const pipeline = [
      {
        $match: {
          softDelete: { $ne: true },
          ...postedVoucherMatch(),
          "VoucharData.Account": { $in: accountMatchIds },
          ...(dateRange || {}),
        },
      },
      ...matchVoucherDateDayStages(from, to),
    ];
    const shrink = this.#shrinkLinesStage(accountIdStrings);
    if (shrink) pipeline.push(shrink);
    pipeline.push({ $unwind: "$VoucharData" });
    pipeline.push({
      $match: {
        $expr: {
          $in: [{ $toString: "$VoucharData.Account" }, accountIdStrings],
        },
      },
    });

    if (storeIds.length) {
      const storeMatchIds = [...new Set(storeIds.map(String))];
      pipeline.push({
        $match: { $expr: { $in: [storeExpr, storeMatchIds] } },
      });
    }

    pipeline.push({
      $group: {
        _id: {
          Account: { $toString: "$VoucharData.Account" },
          store: storeExpr,
        },
        Debit: { $sum: toAmountExpr("$VoucharData.Debit") },
        Credit: { $sum: toAmountExpr("$VoucharData.Credit") },
      },
    });

    return agg(Voucher, pipeline);
  }

  async #findByChunks(Model, field, values, projection) {
    const list = [...new Set((values || []).map(String).filter(Boolean))];
    if (!list.length) return [];
    const chunkSize = 4000;
    const out = [];
    for (let i = 0; i < list.length; i += chunkSize) {
      const chunk = list.slice(i, i + chunkSize);
      const docs = await Model.find(
        { [field]: { $in: chunk } },
        projection,
      ).lean();
      out.push(...docs);
    }
    return out;
  }

  async withPrAndSlInvoiceRefs(rows = []) {
    const purchaseNumbers = collectPrPurchaseInvoiceNumbers(rows);
    const salesNumbers = collectSlSalesInvoiceNumbers(rows);

    const [purchaseInvoices, salesInvoices] = await Promise.all([
      this.#findByChunks(PurchaseInvoice, "PurchaseInvoice", purchaseNumbers, {
        PurchaseInvoice: 1,
        InvoiceRef: 1,
      }),
      this.#findByChunks(SalesInvoice, "SalesInvoice", salesNumbers, {
        SalesInvoice: 1,
        SalesFlowRef: 1,
      }),
    ]);

    const invoiceRefByPurchaseInvoice = {};
    for (const invoice of purchaseInvoices) {
      if (invoice?.PurchaseInvoice) {
        invoiceRefByPurchaseInvoice[invoice.PurchaseInvoice] =
          invoice.InvoiceRef || "";
      }
    }
    const salesFlowRefByInvoice = {};
    for (const invoice of salesInvoices) {
      if (invoice?.SalesInvoice) {
        salesFlowRefByInvoice[invoice.SalesInvoice] =
          invoice.SalesFlowRef || "";
      }
    }

    return attachPrInvoiceRefs(rows, invoiceRefByPurchaseInvoice).map((item) => {
      if (isSlVoucher(item?.VoucherType, item?.VoucherNumber)) {
        const invoiceNumber = String(item?.VoucherNumber || "").trim().slice(2);
        const salesFlowRef =
          salesFlowRefByInvoice[invoiceNumber] || item.SalesFlowRef || "";
        return {
          ...item,
          SalesFlowRef: salesFlowRef,
          Ref: salesFlowRef || item.Ref || "",
        };
      }
      if (
        String(item?.VoucherType || "")
          .trim()
          .toLowerCase() === "pr" ||
        String(item?.VoucherNumber || "")
          .trim()
          .toLowerCase()
          .startsWith("pr")
      ) {
        return { ...item, Ref: item.InvoiceRef || item.Ref || "" };
      }
      return item;
    });
  }
}
