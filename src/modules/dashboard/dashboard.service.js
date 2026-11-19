import { HTTP_STATUS } from "../../constants/httpStatus.js";
import { AppError } from "../../errors/AppError.js";
import { labels } from "../../labels/index.js";
import { asNum, money } from "../../utils/number.js";
import { isSuperAdminUser } from "../../utils/userAccess.js";
import {
  DashboardRepository,
  fiscalYearStartYmd,
  yesterdayYmd,
} from "./dashboard.repository.js";

const repo = new DashboardRepository();

const ymd = (value = new Date()) => {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
};

/** Boss / Admin / Super Admin — matches frontend selectIsBoss. */
export const assertDashboardAccess = (user) => {
  if (isSuperAdminUser(user)) return;
  if (user?.isBoss === true) return;
  const type = String(user?.userType || "").trim();
  if (
    type === "Admin" ||
    type === "Super Admin User" ||
    type.toLowerCase() === "boss"
  ) {
    return;
  }
  throw new AppError(HTTP_STATUS.FORBIDDEN, labels.accessDenied);
};

const mapInvestmentDoc = (doc, { fromCache = false } = {}) => {
  if (!doc) return null;
  const rows = Array.isArray(doc.rows) ? doc.rows : [];
  const mappedRows = rows.map((row, index) => ({
    id: row.id ?? row._id ?? index + 1,
    name: row.name ?? row.StoreName ?? "",
    total: money(row.total ?? row.clientReceivable),
    basis: row.basis ?? "",
    payable: money(row.payable ?? row.ledgerBalance),
    stockValue: money(row.stockValue),
    claimReceivable: money(row.claimReceivable),
    monthPurchase: money(row.monthPurchase),
    monthSale: money(row.monthSale),
    failed: Boolean(row.failed),
  }));

  const sum = (key) =>
    money(mappedRows.reduce((total, row) => total + asNum(row[key]), 0));

  const grandReceivable = money(doc.grandReceivable) || sum("total");
  const grandPayable = money(doc.grandPayable) || sum("payable");
  const grandStock = money(doc.grandStock) || sum("stockValue");
  const grandClaim = money(doc.grandClaim) || sum("claimReceivable");

  return {
    rows: mappedRows,
    startDate: doc.startDate || "",
    endDate: doc.endDate || "",
    reportDate: doc.reportDate || "",
    generatedAt: doc.updatedAt || doc.createdAt || "",
    fromCache: Boolean(fromCache || doc.fromCache),
    grandReceivable,
    grandPayable,
    grandStock,
    grandClaim,
    grandInvestment: money(
      asNum(doc.grandInvestment) ||
        grandReceivable + grandPayable + grandStock + grandClaim,
    ),
    grandMonthPurchase: money(doc.grandMonthPurchase) || sum("monthPurchase"),
    grandMonthSale: money(doc.grandMonthSale) || sum("monthSale"),
  };
};

export const bankBalancesService = async (user) => {
  assertDashboardAccess(user);

  const startDate = fiscalYearStartYmd();
  const endDate = yesterdayYmd();
  const series = await repo.bankAccountSeries();
  const accounts = await repo.findBankAccounts(series);
  const accountIds = accounts.map((account) => String(account._id));
  const accountIdSet = new Set(accountIds);

  const opening = await repo.findOpeningForDate(startDate);
  const openMap = repo.openingBalancesByAccount(opening, accountIdSet);
  const moveMap = await repo.movementBalancesByAccount(
    accountIds,
    startDate,
    endDate,
  );

  const banks = accounts
    .map((account) => {
      const id = String(account._id);
      const balance = money(asNum(openMap.get(id)) + asNum(moveMap.get(id)));
      return {
        id,
        code: account.AccountCode || "",
        name: account.AccountName || "",
        AccountCode: account.AccountCode || "",
        AccountName: account.AccountName || "",
        balance,
      };
    })
    .filter((bank) => bank.balance !== 0)
    .sort((left, right) =>
      String(left.code).localeCompare(String(right.code), undefined, {
        numeric: true,
      }),
    );

  const total = money(banks.reduce((sum, bank) => sum + asNum(bank.balance), 0));

  return {
    period: { startDate, endDate },
    startDate,
    endDate,
    banks,
    total,
  };
};

export const dashboardSummaryService = async (user) => {
  assertDashboardAccess(user);
  const bankBalances = await bankBalancesService(user);
  const latest = await repo.findLatestInvestmentReport(ymd());
  return {
    bankBalances,
    investmentReport: mapInvestmentDoc(latest, { fromCache: true }),
  };
};

export const investmentReportLatestService = async (user) => {
  assertDashboardAccess(user);
  const today = ymd();
  const todayDoc = await repo.findLatestInvestmentReport(today);
  if (todayDoc) {
    return mapInvestmentDoc(todayDoc, { fromCache: true });
  }
  const any = await repo.findLatestInvestmentReport();
  if (!any) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.investmentReportNotFound);
  }
  return mapInvestmentDoc(any, { fromCache: true });
};

/**
 * Full regenerate is heavy (aging + stock + ledger per store).
 * Until that pipeline is ported, reuse today's saved report or the latest one.
 */
export const investmentReportGenerateService = async (user, body = {}) => {
  assertDashboardAccess(user);
  const today = ymd();
  const force = Boolean(body?.force);

  if (!force) {
    const todayDoc = await repo.findLatestInvestmentReport(today);
    if (todayDoc) {
      return mapInvestmentDoc(todayDoc, { fromCache: true });
    }
  }

  const latest = await repo.findLatestInvestmentReport();
  if (!latest) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.investmentReportNotFound);
  }

  const startDate = body?.startDate || latest.startDate || "2020-01-01";
  const endDate = body?.endDate || yesterdayYmd();
  const saved = await repo.saveInvestmentReport({
    reportDate: today,
    startDate,
    endDate,
    rows: latest.rows || [],
    generatedBy: user?.email || user?.userId || "system",
    grandReceivable: latest.grandReceivable,
    grandPayable: latest.grandPayable,
    grandStock: latest.grandStock,
    grandClaim: latest.grandClaim,
    grandInvestment: latest.grandInvestment,
    grandMonthPurchase: latest.grandMonthPurchase,
    grandMonthSale: latest.grandMonthSale,
  });

  return mapInvestmentDoc(saved, { fromCache: false });
};
