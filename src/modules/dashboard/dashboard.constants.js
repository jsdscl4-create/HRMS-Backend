/** Investment report history start — matches FE Dashboard.constants. */
export const INVESTMENT_REPORT_START_DATE = "2020-01-01";

/** Default bank series when Administrative.bankAccountSeries is empty. */
export const DEFAULT_BANK_ACCOUNT_SERIES = "10202";

/**
 * Legacy JS-ERP Investment Report hard-codes (same IDs as
 * InvestmentReportPopup.jsx). Do not derive from Administrative.vendors —
 * that field is often empty while payable still posts to Sundry Creditors.
 */
export const PAYABLE_ACCOUNT_ID = "6883385a52625d01fb5b3fe0";

/** PCL — company-level Sundry Debtor Balance is shown on this store once. */
export const SUNDRY_STORE_ID = "69589f74bed54ca7db54930c";

/**
 * One day before FY 2026-07-01. A start of 2026-07-01 drops ~499,710 from
 * the sundry closing (legacy comment).
 */
export const SUNDRY_START_DATE = "2026-06-30";
