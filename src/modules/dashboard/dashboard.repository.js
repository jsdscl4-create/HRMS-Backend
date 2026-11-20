import mongoose from "mongoose";
import { Voucher } from "../../model/voucher.model.js";
import { ChartOfAccount } from "../setups/accountSetups/chartOfAccount/chartOfAccount.model.js";
import { Administrative } from "../setups/accountSetups/administrative/administrative.model.js";
import { Store } from "../setups/userSetups/store/store.model.js";
import { AccountOpening } from "../setups/openings/accountOpening/accountOpening.model.js";
import { ClientOpening } from "../setups/openings/clientOpening/clientOpening.model.js";
import { Distributor } from "../setups/distributorSetups/distributor/distributor.model.js";
import { PurchaseInvoice } from "../transactions/purchaseInovice/purchaseInvoice.model.js";
import { SalesInvoice } from "../transactions/saleInvoice/salesInvoice.model.js";
import { DistrbutorInvoice } from "../distributor/saleInvoice/saleInvoice.model.js";
import { CustomerChqReceived } from "../transactions/customerCheque/customerCheque.model.js";
import { Customer } from "../setups/customerSetups/customer/customer.model.js";
import { notDeleted } from "../../utils/notDeleted.js";
import { toObjectId, toObjectIds } from "../../utils/objectId.js";
import { voucherDateRange } from "../reports/accountReports/clientLedger/clientLedger.repository.js";
import { SavedInvestmentReport } from "./savedInvestmentReport.model.js";
const numExpr = (path) => ({
  $convert: {
    input: {
      $cond: [
        { $eq: [{ $type: path }, "string"] },
        { $trim: { input: path } },
        path,
      ],
    },
    to: "double",
    onError: 0,
    onNull: 0,
  },
});

const storeIdExpr = {
  $toString: {
    $ifNull: ["$Store", { $ifNull: ["$store", ""] }],
  },
};

/**
 * Legacy GernalLager uses string YYYY-MM-DD compares on VoucherDate.
 * Most vouchers still store dates as strings — avoid mongoose Date casting
 * via $or ranges (that drops / skews store-wise payable totals).
 */
const stringDateRange = (fromDay, toDay) => {
  const range = {};
  if (fromDay) range.$gte = String(fromDay);
  if (toDay) range.$lte = String(toDay);
  return Object.keys(range).length ? { VoucherDate: range } : {};
};

export class DashboardRepository {
  async findAdministrative() {
    return Administrative.findOne({}).lean();
  }

  async findBankAccountsBySeries(series) {
    const prefix = String(series || "").trim();
    if (!prefix) return [];
    const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    // Legacy BankBalances: Stage-4 codes longer than the series prefix
    // (e.g. 10202001, not the parent 10202 itself).
    const accounts = await ChartOfAccount.find({
      ...notDeleted,
      isActive: mongoose.trusted({ $ne: false }),
      Stage: "4",
      AccountCode: mongoose.trusted({
        $regex: `^${escaped}`,
      }),
    })
      .select("AccountCode AccountName Stage")
      .lean();

    return accounts.filter(
      (acc) => String(acc.AccountCode || "").length > prefix.length,
    );
  }

  /**
   * AccountOpening covering startDay — same query as JS-ERP GernalLager
   * (DateStart ≤ start AND DateEnd ≥ start). No soft-delete fallback that
   * picks an older FY opening and inflates balances.
   */
  async findCoveringAccountOpening(startDay) {
    const day = String(startDay || "");
    if (!day) return null;
    const rows = await AccountOpening.find({
      DateStart: mongoose.trusted({ $lte: day }),
      DateEnd: mongoose.trusted({ $gte: day }),
    })
      .sort({ DateStart: -1 })
      .lean();
    return rows[0] || null;
  }

  #accountInFilter(accountIds) {
    const oids = toObjectIds(accountIds);
    const texts = [...new Set(accountIds.map((id) => String(id || "").trim()).filter(Boolean))];
    const values = [...oids, ...texts];
    if (!values.length) return null;
    return mongoose.trusted({ $in: values });
  }

  /**
   * Sum Debit/Credit on voucher lines for accounts in [fromDay, toDay].
   * Account match supports both ObjectId and legacy string ids.
   */
  async aggregateAccountMovements(accountIds, fromDay, toDay) {
    const accountFilter = this.#accountInFilter(accountIds);
    if (!accountFilter || !fromDay || !toDay || String(fromDay) > String(toDay)) {
      return new Map();
    }

    const rows = await Voucher.aggregate([
      {
        $match: {
          ...voucherDateRange(fromDay, toDay),
          "VoucharData.Account": accountFilter,
        },
      },
      { $unwind: "$VoucharData" },
      {
        $match: {
          "VoucharData.Account": accountFilter,
        },
      },
      {
        $group: {
          _id: { $toString: "$VoucharData.Account" },
          debit: { $sum: numExpr("$VoucharData.Debit") },
          credit: { $sum: numExpr("$VoucharData.Credit") },
        },
      },
    ]);

    const map = new Map();
    for (const row of rows) {
      map.set(String(row._id), {
        debit: Number(row.debit) || 0,
        credit: Number(row.credit) || 0,
      });
    }
    return map;
  }

  /**
   * Exact JS-ERP GernalLager balance for dashboard Bank Balances:
   * yearOpening (AccountsData) + vouchers[opening.DateStart .. start-1]
   * + vouchers[startDate .. endDate], then Debit − Credit per account.
   */
  async aggregateGernalLagerBalances(accountIds, startDate, endDate) {
    const ids = [...new Set((accountIds || []).map(String).filter(Boolean))];
    const totals = new Map(ids.map((id) => [id, { debit: 0, credit: 0 }]));
    if (!ids.length || !startDate || !endDate) return totals;

    const add = (accountId, debit, credit) => {
      const key = String(accountId || "");
      if (!key || !totals.has(key)) return;
      const cur = totals.get(key);
      cur.debit += Number(debit) || 0;
      cur.credit += Number(credit) || 0;
    };

    const opening = await this.findCoveringAccountOpening(startDate);
    const nextDate = opening?.DateStart ? String(opening.DateStart) : null;
    const before = this.#dayBefore(startDate);

    for (const line of opening?.AccountsData || []) {
      add(line?.Account, line?.Debit, line?.Credit);
    }

    const [beforeMov, periodMov] = await Promise.all([
      nextDate && before && nextDate <= before
        ? this.aggregateAccountMovements(ids, nextDate, before)
        : Promise.resolve(new Map()),
      this.aggregateAccountMovements(ids, startDate, endDate),
    ]);

    for (const map of [beforeMov, periodMov]) {
      for (const [accountId, t] of map) {
        add(accountId, t.debit, t.credit);
      }
    }

    return totals;
  }

  /**
   * Store-wise GernalLager balance for one account (legacy Investment Report
   * payable / ledger column). Same pieces as GernalLager:
   * AccountsData opening + vouchers[opening.DateStart..start-1] + period,
   * grouped by store (string or ObjectId Account / store ids).
   */
  async aggregateAccountBalanceByStore(accountId, fromDay, toDay) {
    const accountFilter = this.#accountInFilter([accountId]);
    if (!accountFilter || !fromDay || !toDay) return new Map();

    const opening = await this.findCoveringAccountOpening(fromDay);
    const nextDate = opening?.DateStart ? String(opening.DateStart) : null;
    const before = this.#dayBefore(fromDay);

    const storeExpr = {
      $toString: {
        $ifNull: [
          "$VoucharData.store",
          { $ifNull: ["$VoucharData.Store", ""] },
        ],
      },
    };

    const sumByStore = async (dateFrom, dateTo) => {
      if (!dateFrom || !dateTo || String(dateFrom) > String(dateTo)) return [];
      return Voucher.collection
        .aggregate([
          {
            $match: {
              ...stringDateRange(dateFrom, dateTo),
              "VoucharData.Account": accountFilter,
            },
          },
          { $unwind: "$VoucharData" },
          { $match: { "VoucharData.Account": accountFilter } },
          {
            $group: {
              _id: storeExpr,
              debit: { $sum: numExpr("$VoucharData.Debit") },
              credit: { $sum: numExpr("$VoucharData.Credit") },
            },
          },
        ])
        .toArray();
    };

    const totals = new Map();
    const add = (storeId, debit, credit) => {
      const key = String(storeId || "");
      const cur = totals.get(key) || { debit: 0, credit: 0 };
      cur.debit += Number(debit) || 0;
      cur.credit += Number(credit) || 0;
      totals.set(key, cur);
    };

    const accKey = String(accountId);
    for (const line of opening?.AccountsData || []) {
      if (String(line?.Account || "") !== accKey) continue;
      add(line?.store || line?.Store || "", line?.Debit, line?.Credit);
    }

    const [beforeRows, periodRows] = await Promise.all([
      nextDate && before && nextDate <= before
        ? sumByStore(nextDate, before)
        : Promise.resolve([]),
      sumByStore(fromDay, toDay),
    ]);

    for (const row of beforeRows) add(row._id, row.debit, row.credit);
    for (const row of periodRows) add(row._id, row.debit, row.credit);

    const balances = new Map();
    for (const [storeId, t] of totals) {
      balances.set(storeId, t.debit - t.credit);
    }
    return balances;
  }

  #dayBefore(day) {
    if (!day) return null;
    const [y, m, d] = String(day).split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
  }

  /** Legacy `/store/OnlyActive` — strict `isActive: true` only. */
  async findActiveStores() {
    return Store.find({
      ...notDeleted,
      isActive: true,
    })
      .select(
        "StoreName code Location BalanceFromAging StockWithoutTax isActive",
      )
      .sort({ StoreName: 1 })
      .lean();
  }

  async findDistributorIds() {
    const docs = await Distributor.find({ ...notDeleted })
      .select("_id")
      .lean();
    return docs.map((d) => String(d._id));
  }

  /**
   * Same party universe as legacy dashboard Investment Report preload:
   * /customer + /Distrbutor → selectedClients filter on aging rows.
   */
  async findInvestmentPartyIds() {
    const [customers, distributors] = await Promise.all([
      Customer.find({ ...notDeleted }).select("_id").lean(),
      Distributor.find({ ...notDeleted }).select("_id").lean(),
    ]);
    return new Set(
      [...customers, ...distributors].map((d) => String(d._id)).filter(Boolean),
    );
  }

  /**
   * Legacy GernalLager/DebtorBalance for distributor clients only.
   * Client opening covering fromDay + vouchers[opening.DateStart..from-1]
   * + vouchers[fromDay..toDay], then sum Debit−Credit for distributor Clients.
   */
  async aggregateSundryReceivable(distributorIds, fromDay, toDay) {
    const idSet = new Set((distributorIds || []).map(String).filter(Boolean));
    if (!idSet.size || !fromDay || !toDay) return 0;

    const day = String(fromDay);
    const clientOpening = await ClientOpening.findOne({
      DateStart: mongoose.trusted({ $lte: day }),
      DateEnd: mongoose.trusted({ $gte: day }),
    })
      .sort({ DateStart: -1 })
      .lean();

    const nextDate = clientOpening?.DateStart
      ? String(clientOpening.DateStart)
      : null;
    const before = this.#dayBefore(fromDay);

    const bal = new Map();
    const touch = (clientId) => {
      const key = String(clientId || "");
      if (!key || !idSet.has(key)) return null;
      if (!bal.has(key)) {
        bal.set(key, {
          OpeningDebit: 0,
          OpeningCredit: 0,
          totalDebit: 0,
          totalCredit: 0,
        });
      }
      return bal.get(key);
    };

    for (const line of clientOpening?.ClientData || []) {
      const cur = touch(line?.Client);
      if (!cur) continue;
      cur.OpeningDebit += Number(line?.Debit) || 0;
      cur.OpeningCredit += Number(line?.Credit) || 0;
    }

    const pull = async (dateFrom, dateTo, beforeFlag) => {
      if (!dateFrom || !dateTo || String(dateFrom) > String(dateTo)) return;
      const rows = await Voucher.collection
        .aggregate([
          { $match: { ...stringDateRange(dateFrom, dateTo) } },
          { $unwind: "$VoucharData" },
          {
            $match: {
              "VoucharData.Client": { $exists: true, $nin: [null, ""] },
            },
          },
          {
            $group: {
              _id: { $toString: "$VoucharData.Client" },
              debit: { $sum: numExpr("$VoucharData.Debit") },
              credit: { $sum: numExpr("$VoucharData.Credit") },
            },
          },
        ])
        .toArray();
      for (const row of rows) {
        const cur = touch(row._id);
        if (!cur) continue;
        if (beforeFlag) {
          cur.OpeningDebit += Number(row.debit) || 0;
          cur.OpeningCredit += Number(row.credit) || 0;
        } else {
          cur.totalDebit += Number(row.debit) || 0;
          cur.totalCredit += Number(row.credit) || 0;
        }
      }
    };

    await Promise.all([
      pull(nextDate, before, true),
      pull(fromDay, toDay, false),
    ]);

    let total = 0;
    for (const t of bal.values()) {
      total +=
        t.OpeningDebit + t.totalDebit - t.totalCredit - t.OpeningCredit;
    }
    return total;
  }

  /**
   * Legacy getOnlyInvoiceAging + InvestmentReportPopup receivable:
   * sales/openings/DSL where amounts still open, then
   * remaining + unused cheque, count only when > 1.
   * Openings with no Store are counted on every aging store (same as old
   * FE filter: `if (storeId && storeId !== st) skip`).
   */
  /**
   * Byte-for-byte legacy getOnlyInvoiceAging + InvestmentReportPopup math
   * (verified: CBL01 === saved report 24,785,329).
   */
  async aggregateAgingReceivableByStore({
    startDate,
    endDate,
    storeIds,
    chqByInvoice = {},
    partyIds = null,
  }) {
    const ids = (storeIds || []).map(String).filter(Boolean);
    const result = new Map(ids.map((id) => [id, 0]));
    if (!ids.length || !startDate || !endDate) return result;

    const partySet =
      partyIds instanceof Set
        ? partyIds
        : Array.isArray(partyIds) && partyIds.length
          ? new Set(partyIds.map(String))
          : null;

    const start = new Date(String(startDate));
    const end = new Date(String(endDate));

    // Store ids as strings only — legacy invoices store Store as string.
    // Mixing ObjectIds changes the match set and inflates totals.
    const [salesDocs, openingDocs, dslDocs] = await Promise.all([
      SalesInvoice.collection
        .find({
          SalesInvoiceDate: { $gte: String(startDate), $lte: String(endDate) },
          PostStatus: true,
          Store: { $in: ids },
        })
        .project({
          SalesInvoice: 1,
          Store: 1,
          Client: 1,
          TotalAmount: 1,
          RecivedAmount: 1,
          RemainingAmount: 1,
          RemaingAmount: 1,
        })
        .toArray(),
      (async () => {
        const { InvoiceOpening } = await import(
          "../setups/openings/invoiceOpening/invoiceOpening.model.js"
        );
        return InvoiceOpening.find({}).select("InvoiceData").lean();
      })(),
      DistrbutorInvoice.collection
        .find({
          InvoiceDate: { $gte: String(startDate), $lte: String(endDate) },
          Store: { $in: ids },
          $expr: {
            $ne: [
              { $toDouble: { $ifNull: ["$TotalAmount", 0] } },
              { $toDouble: { $ifNull: ["$RecivedAmount", 0] } },
            ],
          },
        })
        .project({
          DitributorInvoiceCode: 1,
          Store: 1,
          Distrbutor: 1,
          Client: 1,
          TotalAmount: 1,
          RecivedAmount: 1,
          Remaining: 1,
          RemaingAmount: 1,
          RemainingAmount: 1,
          Amount: 1,
        })
        .toArray(),
    ]);

    const openingFilter = [];
    for (const opening of openingDocs || []) {
      for (const line of opening.InvoiceData || []) {
        const d = new Date(line.date);
        if (!(d >= start && d <= end)) continue;
        if (Number(line?.Amount) === Number(line?.RecivedAmount)) continue;
        openingFilter.push({ ...line, PostStatus: true });
      }
    }

    // Legacy: TotalAmount !== RecivedAmount (loose). Openings have no
    // TotalAmount so they always pass this check.
    const openSales = openingFilter.concat(salesDocs).filter(
      (item) => item?.TotalAmount !== item?.RecivedAmount,
    );
    const totalData = openSales.concat(dslDocs);

    const invoiceAgingAmount = (row) => {
      const remaining =
        Number(
          row?.RemainingAmount ??
            row?.RemaingAmount ??
            row?.Remaining ??
            Number(row?.Amount || 0) - Number(row?.RecivedAmount || 0),
        ) || 0;
      const inv =
        row?.SalesInvoice || row?.Invoice || row?.DitributorInvoiceCode;
      const chq =
        inv != null && inv !== ""
          ? Number(chqByInvoice[String(inv)]) || 0
          : 0;
      return remaining + chq;
    };

    for (const row of totalData) {
      const rowStore = row.Store || row.store;
      const storeId = rowStore ? String(rowStore) : "";
      // Legacy FE: if storeId set and !== current store → skip.
      // No storeId → counted on every aging store.
      const clientId = String(row.Client || row.Distrbutor || "");
      if (partySet?.size && !partySet.has(clientId)) continue;

      const receivable = invoiceAgingAmount(row);
      if (receivable <= 1) continue;

      if (!storeId) {
        for (const sid of ids) {
          result.set(sid, (result.get(sid) || 0) + receivable);
        }
        continue;
      }
      if (!result.has(storeId)) continue;
      result.set(storeId, (result.get(storeId) || 0) + receivable);
    }

    for (const [storeId, value] of result) {
      result.set(storeId, Number(value.toFixed(2)));
    }
    return result;
  }

  async aggregateMonthPurchaseByStore(fromDay, toDay) {
    const rows = await PurchaseInvoice.aggregate([
      {
        $match: {
          PurchaseInvoiceDate: mongoose.trusted({
            $gte: String(fromDay),
            $lte: String(toDay),
          }),
          PostStatus: mongoose.trusted({ $in: [true, "true", "Posted"] }),
        },
      },
      {
        $group: {
          _id: storeIdExpr,
          total: { $sum: numExpr("$TotalAmount") },
        },
      },
    ]);
    const map = new Map();
    for (const row of rows) {
      if (!row._id) continue;
      map.set(String(row._id), Number(row.total) || 0);
    }
    return map;
  }

  /**
   * Legacy SalesinvoiceSummry: normal sales (PostStatus true) + distributor
   * invoices (no PostStatus filter), summed by store.
   */
  async aggregateMonthSaleByStore(fromDay, toDay) {
    const sumExpr = {
      $sum: {
        $convert: {
          input: "$TotalAmount",
          to: "double",
          onError: 0,
          onNull: 0,
        },
      },
    };
    const storeGroup = { $toString: { $ifNull: ["$Store", ""] } };

    const [sales, dsl] = await Promise.all([
      SalesInvoice.collection
        .aggregate([
          {
            $match: {
              SalesInvoiceDate: {
                $gte: String(fromDay),
                $lte: String(toDay),
              },
              PostStatus: true,
            },
          },
          { $group: { _id: storeGroup, total: sumExpr } },
        ])
        .toArray(),
      DistrbutorInvoice.collection
        .aggregate([
          {
            $match: {
              InvoiceDate: {
                $gte: String(fromDay),
                $lte: String(toDay),
              },
            },
          },
          { $group: { _id: storeGroup, total: sumExpr } },
        ])
        .toArray(),
    ]);

    const map = new Map();
    for (const row of [...sales, ...dsl]) {
      if (!row._id) continue;
      const key = String(row._id);
      map.set(key, (map.get(key) || 0) + (Number(row.total) || 0));
    }
    return map;
  }

  /**
   * Exact JS-ERP getOnlyUnused → invoice amount map.
   * Reads legacy `customerchqreciveds` (4354 docs). New spelling collection
   * is almost empty and must not be the only source.
   */
  async unusedChequeAmountByInvoice() {
    const db = CustomerChqReceived.db;
    const docs = await db
      .collection("customerchqreciveds")
      .find({})
      .project({ grouped: 1 })
      .toArray();

    const allItems = docs.flatMap((doc) =>
      (doc.grouped || []).flatMap((group) =>
        (group.items || []).map((item) => ({
          ...item,
          status: item.status,
          staus: item.staus,
        })),
      ),
    );

    const onlyPending = allItems
      .filter((item) => {
        const status = item.status || item.staus;
        return (
          status !== "Bounce" &&
          status !== "Realize" &&
          status !== "Reject" &&
          status !== "Clear" &&
          status !== "ReturntoCustomer" &&
          status !== "Return to customer"
        );
      })
      .filter((val) => val.staus !== "Return to customer")
      .filter((chq) => chq.staus !== "Bounce")
      .filter((re) => re.staus !== "Realize")
      .filter((ret) => ret.staus !== "ReturntoCustomer")
      .filter((val) => val.staus !== "Clear")
      .filter((val) => val.staus !== "Reject");

    const map = {};
    for (const item of onlyPending) {
      if (item.Invoice === undefined || item.Invoice === null || item.Invoice === "") {
        continue;
      }
      const inv = String(item.Invoice);
      map[inv] = (map[inv] || 0) + (Number(item.Amount) || 0);
    }
    return map;
  }

  async findLatestSavedReport(reportDate) {
    return SavedInvestmentReport.findOne({ reportDate: String(reportDate) }).lean();
  }

  async saveInvestmentReport({
    reportDate,
    startDate,
    endDate,
    rows,
    totals,
    generatedBy,
  }) {
    return SavedInvestmentReport.findOneAndUpdate(
      { reportDate: String(reportDate) },
      {
        $set: {
          startDate: String(startDate || ""),
          endDate: String(endDate || ""),
          rows: Array.isArray(rows) ? rows : [],
          totals: totals || {},
          generatedBy: String(generatedBy || ""),
        },
      },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
    ).lean();
  }
}

export const dashboardRepository = new DashboardRepository();
