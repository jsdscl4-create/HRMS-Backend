import mongoose from "mongoose";
import { Voucher } from "../../../../model/voucher.model.js";
import { notDeleted } from "../../../../utils/notDeleted.js";
import { idMatchList } from "../../../../utils/objectId.js";
import { ChartOfAccount } from "../../../setups/accountSetups/chartOfAccount/chartOfAccount.model.js";
import { Administrative } from "../../../setups/accountSetups/administrative/administrative.model.js";
import { AccountOpening } from "../../../setups/openings/accountOpening/accountOpening.model.js";
import { Store } from "../../../setups/userSetups/store/store.model.js";
import { PaymentReceived } from "../../../transactions/paymentReceived/paymentReceived.model.js";
import { Distributor } from "../../../setups/distributorSetups/distributor/distributor.model.js";
import { Customer } from "../../../setups/customerSetups/customer/customer.model.js";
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

export const normalizeStoreId = (value) => {
  const s = value == null ? "" : String(value).trim();
  if (!s || s === "0" || s === "null" || s === "undefined") return "0";
  return s;
};

export class CashBookRepository {
  async ensureIndexes() {
    try {
      await Voucher.collection.createIndex(
        { VoucherDate: 1, "VoucharData.Account": 1 },
        { background: true, name: "cash_book_date_account" },
      );
    } catch {
      /* best-effort */
    }
    try {
      await PaymentReceived.collection.createIndex(
        { ReciptDate: 1, ReciptMainAccount: 1 },
        { background: true, name: "cash_book_payment_date_account" },
      );
    } catch {
      /* best-effort */
    }
  }

  async findAdministrative() {
    return Administrative.findOne({})
      .select({ cashAccountSeries: 1 })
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

  /** Stage-4 cash accounts by Administrative.cashAccountSeries prefix. */
  async findCashAccounts({
    search = "",
    limit = 50,
    series = "10201",
    accountIds = null,
  } = {}) {
    const prefix = String(series || "10201").trim() || "10201";
    const escapedPrefix = prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    // Use native collection to avoid Mongoose sanitizeFilter CastError on $regex
    // ("Invalid id (AccountCode)").
    const filter = {
      Stage: "4",
      isActive: { $ne: false },
      softDelete: { $ne: true },
      AccountCode: { $regex: `^${escapedPrefix}` },
    };
    if (Array.isArray(accountIds)) {
      const ids = toMatchIds(accountIds);
      if (!ids.length) return [];
      filter._id = { $in: ids };
    }
    const q = String(search || "").trim();
    if (q) {
      const safe = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$and = [
        { AccountCode: { $regex: `^${escapedPrefix}` } },
        {
          $or: [
            { AccountCode: { $regex: safe, $options: "i" } },
            { AccountName: { $regex: safe, $options: "i" } },
          ],
        },
      ];
      delete filter.AccountCode;
    }
    return ChartOfAccount.collection
      .find(filter, { projection: { AccountCode: 1, AccountName: 1 } })
      .sort({ AccountCode: 1 })
      .limit(limit)
      .toArray();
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

  /** Own-line Debit/Credit sums for account from→to (opening movements). */
  async findBeforeSums({ from, to, accountId }) {
    if (!from || !to || from > to) return { Debit: 0, Credit: 0 };
    const accountMatchIds = toMatchIds([accountId]);
    if (!accountMatchIds.length) return { Debit: 0, Credit: 0 };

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
      {
        $group: {
          _id: null,
          Debit: { $sum: toAmountExpr("$VoucharData.Debit") },
          Credit: { $sum: toAmountExpr("$VoucharData.Credit") },
        },
      },
    ];
    const rows = await agg(Voucher, pipeline);
    return rows[0] || { Debit: 0, Credit: 0 };
  }

  /**
   * Full vouchers that touch the cash account (for contra-line cash book view).
   */
  async findCashBookVouchers({ startDate, endDate, accountId }) {
    if (!startDate || !endDate || startDate > endDate) return [];
    const accountMatchIds = toMatchIds([accountId]);
    if (!accountMatchIds.length) return [];

    return Voucher.collection
      .find(
        {
          ...voucherDateRange(startDate, endDate),
          ...postedVoucherMatch(),
          "VoucharData.Account": { $in: accountMatchIds },
        },
        {
          projection: {
            VoucherNumber: 1,
            VoucherType: 1,
            VoucherDate: 1,
            VoucharData: 1,
            Cheque: 1,
            ChequeNumber: 1,
          },
        },
      )
      .sort({ VoucherDate: 1, VoucherNumber: 1 })
      .toArray();
  }

  async findAccountsByIds(ids = []) {
    const oids = idMatchList(ids);
    if (!oids.length) return [];
    return ChartOfAccount.find({ _id: { $in: oids }, ...notDeleted })
      .select({ AccountCode: 1, AccountName: 1 })
      .lean();
  }

  async findStoresByIds(storeIds = []) {
    const realIds = storeIds.filter((id) => id && id !== "0");
    const oids = idMatchList(realIds);
    if (!oids.length) return [];
    return Store.find({ _id: { $in: oids }, ...notDeleted })
      .select({ StoreName: 1 })
      .lean();
  }

  /**
   * Payment receipts in period for cash account summary.
   * Flattened lines — old Cash Book filters Type=Voucher + ReciptMainAccount.
   */
  async findPaymentLines({ startDate, endDate, accountId, storeIds = [] }) {
    const match = {
      ReciptDate: { $gte: String(startDate), $lte: String(endDate) },
    };
    if (accountId) {
      match.$or = [
        { ReciptMainAccount: { $in: toMatchIds([accountId]) } },
        { ReciptMainAccount: null },
        { ReciptMainAccount: { $exists: false } },
        { ReciptMainAccount: "" },
      ];
    }

    const pipeline = [
      { $match: match },
      { $unwind: "$ReciptData" },
      {
        $project: {
          _id: 1,
          ReciptNumber: 1,
          ReciptDate: 1,
          ReciptMainAccount: 1,
          status: 1,
          Type: 1,
          Client: "$ReciptData.Client",
          Store: {
            $let: {
              vars: {
                asStr: {
                  $toString: { $ifNull: ["$ReciptData.store", "0"] },
                },
              },
              in: {
                $cond: [
                  {
                    $or: [
                      { $eq: ["$$asStr", ""] },
                      { $eq: ["$$asStr", "null"] },
                      { $eq: ["$$asStr", "undefined"] },
                    ],
                  },
                  "0",
                  "$$asStr",
                ],
              },
            },
          },
          Debit: toAmountExpr("$ReciptData.Debit"),
          Credit: toAmountExpr("$ReciptData.Credit"),
          Narration: { $ifNull: ["$ReciptData.Narration", ""] },
          ClientRef2: { $ifNull: ["$ReciptData.ClientRef2", ""] },
        },
      },
      { $sort: { ReciptDate: 1, ReciptNumber: 1 } },
    ];

    let rows = await agg(PaymentReceived, pipeline);

    if (storeIds.length) {
      const set = new Set(storeIds.map(String));
      rows = rows.filter((row) => set.has(normalizeStoreId(row.Store)));
    }

    // Old: Type === "Voucher" AND (ReciptMainAccount empty OR equals selected)
    const accountStr = String(accountId || "");
    return rows.filter((row) => {
      const type = String(row.Type || "").trim();
      if (type && type !== "Voucher") return false;
      const main = String(row.ReciptMainAccount ?? "").trim();
      if (!main || main === "null" || main === "undefined") return true;
      return main === accountStr;
    });
  }

  async loadPaymentLookups(lines = []) {
    const clientIds = new Set();
    const accountIds = new Set();
    const storeIds = new Set();
    for (const line of lines) {
      if (line.Client) clientIds.add(String(line.Client));
      if (line.ReciptMainAccount) accountIds.add(String(line.ReciptMainAccount));
      const sid = normalizeStoreId(line.Store);
      if (sid !== "0") storeIds.add(sid);
    }

    const [distributors, customers, accounts, stores] = await Promise.all([
      clientIds.size
        ? Distributor.collection
            .find(
              { _id: { $in: idMatchList([...clientIds]) } },
              { projection: { DistrbutorName: 1 } },
            )
            .toArray()
        : [],
      clientIds.size
        ? Customer.collection
            .find(
              { _id: { $in: idMatchList([...clientIds]) } },
              { projection: { CutomerName: 1 } },
            )
            .toArray()
        : [],
      accountIds.size
        ? ChartOfAccount.find({
            _id: { $in: idMatchList([...accountIds]) },
            ...notDeleted,
          })
            .select({ AccountCode: 1, AccountName: 1 })
            .lean()
        : [],
      storeIds.size
        ? Store.find({ _id: { $in: idMatchList([...storeIds]) }, ...notDeleted })
            .select({ StoreName: 1 })
            .lean()
        : [],
    ]);

    const clientNameById = new Map();
    for (const row of distributors) {
      clientNameById.set(String(row._id), row.DistrbutorName || "");
    }
    for (const row of customers) {
      if (!clientNameById.has(String(row._id))) {
        clientNameById.set(String(row._id), row.CutomerName || "");
      }
    }
    const accountById = new Map(
      accounts.map((a) => [
        String(a._id),
        `${a.AccountCode || ""} - ${a.AccountName || ""}`.trim(),
      ]),
    );
    const storeById = new Map(
      stores.map((s) => [String(s._id), s.StoreName || ""]),
    );
    storeById.set("0", "Head Office");

    return { clientNameById, accountById, storeById };
  }
}

export const cashBookRepository = new CashBookRepository();
