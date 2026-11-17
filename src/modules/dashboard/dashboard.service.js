import { labels } from "../../labels/index.js";
import { fyJuly1FromDay } from "../../utils/date.js";
import { round2 } from "../../utils/number.js";
import {
  DEFAULT_BANK_ACCOUNT_SERIES,
  INVESTMENT_REPORT_START_DATE,
  PAYABLE_ACCOUNT_ID,
  SUNDRY_START_DATE,
  SUNDRY_STORE_ID,
} from "./dashboard.constants.js";
import { dashboardRepository as repo } from "./dashboard.repository.js";
import { computeInvestmentStockByStore } from "./investmentStock.service.js";

const toYmdLocal = (asOf = new Date()) => {
  const d = asOf instanceof Date ? asOf : new Date(asOf);
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
};

const yesterdayYmd = (asOf = new Date()) => {
  const d = asOf instanceof Date ? new Date(asOf) : new Date(asOf);
  d.setDate(d.getDate() - 1);
  return toYmdLocal(d);
};

const monthStartYmd = (asOf = new Date()) => {
  const d = asOf instanceof Date ? asOf : new Date(asOf);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
};

const bankBalancesPeriod = (asOf = new Date()) => ({
  startDate: fyJuly1FromDay(yesterdayYmd(asOf)),
  endDate: yesterdayYmd(asOf),
});

const buildTotals = (rows) => {
  const ok = rows.filter((r) => !r.failed);
  const sum = (key) =>
    ok.reduce((acc, row) => acc + (Number(row[key]) || 0), 0);
  const grandReceivable = sum("total");
  const grandPayable = sum("payable");
  const grandStock = sum("stockValue");
  const grandClaim = sum("claimReceivable");
  return {
    grandReceivable: round2(grandReceivable),
    grandPayable: round2(grandPayable),
    grandStock: round2(grandStock),
    grandClaim: round2(grandClaim),
    grandInvestment: round2(
      grandReceivable + grandPayable + grandStock + grandClaim,
    ),
    grandMonthPurchase: round2(
      rows.reduce((a, r) => a + (Number(r.monthPurchase) || 0), 0),
    ),
    grandMonthSale: round2(
      rows.reduce((a, r) => a + (Number(r.monthSale) || 0), 0),
    ),
  };
};

const shapeSavedPayload = (doc, { fromCache = false } = {}) => {
  const rows = Array.isArray(doc?.rows) ? doc.rows : [];
  const totals = doc?.totals?.grandInvestment != null
    ? doc.totals
    : buildTotals(rows);
  return {
    reportDate: doc?.reportDate || "",
    startDate: doc?.startDate || "",
    endDate: doc?.endDate || "",
    rows,
    ...totals,
    totals,
    generatedAt: doc?.updatedAt || doc?.createdAt || null,
    generatedBy: doc?.generatedBy || "",
    fromCache,
    cached: fromCache,
  };
};

/** GET /Dashboard/BankBalances */
export const bankBalancesService = async () => {
  const period = bankBalancesPeriod();
  const admin = await repo.findAdministrative();
  const series =
    String(admin?.bankAccountSeries || "").trim() ||
    DEFAULT_BANK_ACCOUNT_SERIES;

  const accounts = await repo.findBankAccountsBySeries(series);
  if (!accounts.length) {
    return {
      period,
      startDate: period.startDate,
      endDate: period.endDate,
      banks: [],
      total: 0,
      series,
    };
  }

  const accountIds = accounts.map((a) => String(a._id));
  // Same formula as JS-ERP GernalLager used by the old BankBalances widget.
  const ledgerTotals = await repo.aggregateGernalLagerBalances(
    accountIds,
    period.startDate,
    period.endDate,
  );

  const banks = accounts
    .map((acc) => {
      const id = String(acc._id);
      const t = ledgerTotals.get(id) || { debit: 0, credit: 0 };
      const balance = round2(t.debit - t.credit);
      return {
        id,
        code: acc.AccountCode || "",
        name: acc.AccountName || "Bank Account",
        balance,
      };
    })
    .filter((b) => Number(b.balance) !== 0)
    .sort((a, b) =>
      String(a.code).localeCompare(String(b.code), undefined, {
        numeric: true,
      }),
    );

  const total = round2(banks.reduce((s, b) => s + (Number(b.balance) || 0), 0));

  return {
    period,
    startDate: period.startDate,
    endDate: period.endDate,
    banks,
    total,
    series,
  };
};

/** GET /Dashboard/Summary — bank + whether today's investment cache exists. */
export const dashboardSummaryService = async () => {
  const [bank, latest] = await Promise.all([
    bankBalancesService(),
    repo.findLatestSavedReport(toYmdLocal()),
  ]);
  return {
    bankBalances: bank,
    investmentReport: latest
      ? shapeSavedPayload(latest, { fromCache: true })
      : null,
  };
};

/** GET /Dashboard/InvestmentReport/latest */
export const investmentReportLatestService = async () => {
  const reportDate = toYmdLocal();
  const saved = await repo.findLatestSavedReport(reportDate);
  if (!saved) {
    return {
      reportDate,
      rows: [],
      fromCache: false,
      cached: false,
      message: labels.investmentReportNotFound,
    };
  }
  return shapeSavedPayload(saved, { fromCache: true });
};

/**
 * POST /Dashboard/InvestmentReport/generate
 * body: { startDate?, endDate?, force? }
 */
export const investmentReportGenerateService = async (body = {}, user = {}) => {
  const endDate = String(body.endDate || yesterdayYmd()).slice(0, 10);
  const startDate = String(
    body.startDate || INVESTMENT_REPORT_START_DATE,
  ).slice(0, 10);
  const force = Boolean(body.force);
  const reportDate = toYmdLocal();

  if (!force) {
    const existing = await repo.findLatestSavedReport(reportDate);
    if (existing?.rows?.length) {
      return shapeSavedPayload(existing, { fromCache: true });
    }
  }

  const fyStart = fyJuly1FromDay(endDate);
  const debtorStart = fyStart <= endDate ? fyStart : startDate;
  const sundryStart = SUNDRY_START_DATE;
  const monthStart = monthStartYmd();
  // Legacy month range is 1st of month → today (not yesterday).
  const monthEnd = toYmdLocal();
  const sundryStoreId = String(SUNDRY_STORE_ID || "");
  const payableAccountId = PAYABLE_ACCOUNT_ID;

  const [
    stores,
    distributorIds,
    partyIds,
    monthPurchase,
    monthSale,
    chqByInvoice,
  ] = await Promise.all([
    repo.findActiveStores(),
    repo.findDistributorIds(),
    repo.findInvestmentPartyIds(),
    repo.aggregateMonthPurchaseByStore(monthStart, monthEnd),
    repo.aggregateMonthSaleByStore(monthStart, monthEnd),
    repo.unusedChequeAmountByInvoice(),
  ]);

  const agingStoreIds = stores
    .filter((s) => s.BalanceFromAging === true)
    .map((s) => String(s._id));

  const [payableByStore, sundryReceivable, agingByStore] = await Promise.all([
    repo.aggregateAccountBalanceByStore(
      payableAccountId,
      debtorStart,
      endDate,
    ),
    repo.aggregateSundryReceivable(distributorIds, sundryStart, endDate),
    repo.aggregateAgingReceivableByStore({
      startDate,
      endDate,
      storeIds: agingStoreIds,
      chqByInvoice,
      partyIds,
    }),
  ]);

  // Stock = JS-ERP GetDataByDate + InvestmentReportPopup formula (not stockFlow).
  // StockWithoutTax → TPSale × boxes; else + 18% GST on RetailPrice.
  const stockByStore = await computeInvestmentStockByStore({
    stores,
    startDate: debtorStart,
    endDate,
  });

  const rows = stores.map((store, index) => {
    const storeId = String(store._id);
    const isAging = store.BalanceFromAging === true;
    let total = 0;
    let basis = "Ledger (Current FY)";

    if (storeId === sundryStoreId) {
      total = round2(sundryReceivable);
      basis = "Sundry Debtor Balance";
    } else if (isAging) {
      total = agingByStore.get(storeId) || 0;
      basis = "Invoice Aging";
    } else {
      total = 0;
      basis = "Ledger (Current FY)";
    }

    const payable = round2(payableByStore.get(storeId) || 0);
    const stockValue = stockByStore.get(storeId) || 0;
    const monthPurchaseAmt = round2(monthPurchase.get(storeId) || 0);
    const monthSaleAmt = round2(monthSale.get(storeId) || 0);

    return {
      id: index + 1,
      storeId,
      name: store.StoreName || store.code || storeId,
      total,
      basis,
      payable,
      stockValue,
      claimReceivable: 0,
      monthPurchase: monthPurchaseAmt,
      monthSale: monthSaleAmt,
      // Shape markers so JS-ERP InvestmentReportPopup accepts this saved report
      monthSaleSource: "invoiceSummaryWithoutCal_separate",
      agingSource: "invoiceAgingSameDates",
      ledgerSource: "sundryOnStore69589f74bed54ca7db54930c",
      failed: false,
    };
  });

  const totals = buildTotals(rows);
  const saved = await repo.saveInvestmentReport({
    reportDate,
    startDate,
    endDate,
    rows,
    totals,
    generatedBy: String(user?.userId || user?.email || ""),
  });

  return shapeSavedPayload(saved, { fromCache: false });
};

/** POST export — returns same payload; FE builds Excel client-side. */
export const investmentReportExportService = async (body = {}, user = {}) => {
  if (body?.rows?.length) {
    return {
      rows: body.rows,
      startDate: body.startDate || INVESTMENT_REPORT_START_DATE,
      endDate: body.endDate || yesterdayYmd(),
      ...buildTotals(body.rows),
    };
  }
  return investmentReportGenerateService({ ...body, force: false }, user);
};
