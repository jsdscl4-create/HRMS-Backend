import mongoose from "mongoose";
import { ChartOfAccount } from "../setups/accountSetups/chartOfAccount/chartOfAccount.model.js";
import { AccountOpening } from "../setups/openings/accountOpening/accountOpening.model.js";
import { Administrative } from "../setups/accountSetups/administrative/administrative.model.js";
import { voucherDateRange } from "../reports/accountReports/clientLedger/clientLedger.repository.js";
import { asNum, money } from "../../utils/number.js";
import { toObjectId } from "../../utils/objectId.js";

const DEFAULT_BANK_SERIES = "10202";

const POSTED_STATUS = {
  $in: [true, "true", "True", "Post", "post", "Posted"],
};

const ymd = (value = new Date()) => {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
};

/** FY July–June start (matches frontend bankBalancesPeriod). */
export const fiscalYearStartYmd = (asOf = new Date()) => {
  const date = asOf instanceof Date ? asOf : new Date(asOf);
  if (Number.isNaN(date.getTime())) return "";
  const fyYear =
    date.getMonth() >= 6 ? date.getFullYear() : date.getFullYear() - 1;
  return `${fyYear}-07-01`;
};

export const yesterdayYmd = (asOf = new Date()) => {
  const date = asOf instanceof Date ? new Date(asOf) : new Date(asOf);
  if (Number.isNaN(date.getTime())) return "";
  date.setDate(date.getDate() - 1);
  return ymd(date);
};

const accountRefsOf = (ids = []) => {
  const refs = [];
  for (const id of ids) {
    const text = String(id ?? "").trim();
    if (!text) continue;
    refs.push(text);
    const oid = toObjectId(text);
    if (oid) refs.push(oid);
  }
  return refs;
};

export class DashboardRepository {
  async bankAccountSeries() {
    const admin = await Administrative.findOne()
      .select("bankAccountSeries")
      .lean();
    const series = String(admin?.bankAccountSeries || DEFAULT_BANK_SERIES).trim();
    return series || DEFAULT_BANK_SERIES;
  }

  async findBankAccounts(series) {
    const prefix = String(series || DEFAULT_BANK_SERIES).trim() || DEFAULT_BANK_SERIES;
    return ChartOfAccount.collection
      .find({
        AccountCode: { $regex: `^${prefix}\\d` },
        Stage: "4",
        softDelete: { $ne: true },
      })
      .project({ AccountCode: 1, AccountName: 1 })
      .sort({ AccountCode: 1 })
      .toArray();
  }

  async findOpeningForDate(startDate) {
    return AccountOpening.collection.findOne({
      DateStart: { $lte: String(startDate) },
      DateEnd: { $gte: String(startDate) },
      softDelete: { $ne: true },
    });
  }

  /**
   * Opening Debit−Credit per bank account (string id key).
   * Opening lines may store Account as string or ObjectId.
   */
  openingBalancesByAccount(opening, accountIdSet) {
    const map = new Map();
    const lines = Array.isArray(opening?.AccountsData) ? opening.AccountsData : [];
    for (const line of lines) {
      const key = String(line?.Account ?? "").trim();
      if (!key || !accountIdSet.has(key)) continue;
      map.set(key, money(asNum(map.get(key)) + asNum(line.Debit) - asNum(line.Credit)));
    }
    return map;
  }

  /**
   * Posted voucher Debit−Credit for bank accounts in [startDate, endDate].
   * Matches both string and Date VoucherDate (legacy + new docs).
   */
  async movementBalancesByAccount(accountIds, startDate, endDate) {
    const refs = accountRefsOf(accountIds);
    if (!refs.length) return new Map();

    const dateMatch = voucherDateRange(startDate, endDate);
    const db = mongoose.connection.db;
    const rows = await db
      .collection("vouchers")
      .aggregate([
        {
          $match: {
            status: POSTED_STATUS,
            ...dateMatch,
            "VoucharData.Account": { $in: refs },
          },
        },
        { $unwind: "$VoucharData" },
        { $match: { "VoucharData.Account": { $in: refs } } },
        {
          $group: {
            _id: { $toString: "$VoucharData.Account" },
            debit: {
              $sum: {
                $convert: {
                  input: "$VoucharData.Debit",
                  to: "double",
                  onError: 0,
                  onNull: 0,
                },
              },
            },
            credit: {
              $sum: {
                $convert: {
                  input: "$VoucharData.Credit",
                  to: "double",
                  onError: 0,
                  onNull: 0,
                },
              },
            },
          },
        },
      ])
      .toArray();

    return new Map(
      rows.map((row) => [String(row._id), money(asNum(row.debit) - asNum(row.credit))]),
    );
  }

  async findLatestInvestmentReport(reportDate) {
    const db = mongoose.connection.db;
    const filter = reportDate ? { reportDate: String(reportDate) } : {};
    return db
      .collection("savedinvestmentreports")
      .find(filter)
      .sort({ reportDate: -1, updatedAt: -1, createdAt: -1 })
      .limit(1)
      .next();
  }

  async saveInvestmentReport(doc) {
    const db = mongoose.connection.db;
    const reportDate = String(doc.reportDate || ymd());
    const payload = {
      ...doc,
      reportDate,
      updatedAt: new Date(),
    };
    await db.collection("savedinvestmentreports").updateOne(
      { reportDate },
      { $set: payload, $setOnInsert: { createdAt: new Date() } },
      { upsert: true },
    );
    return this.findLatestInvestmentReport(reportDate);
  }
}

export const dashboardRepository = new DashboardRepository();

