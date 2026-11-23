export {
  periodActivityMonthLabels as periodExpenseMonthLabels,
  HEAD_OFFICE_STORE_ID,
  HEAD_OFFICE_STORE_NAME,
} from "./PeriodActivity.constants.js";

export const periodExpenseDefaultLimit = 20;
export const periodExpenseMaxLimit = 100;
export const periodExpenseAccountPrefix = "5";

export const periodExpenseFilterNote = "Expense accounts (5xxx only)";

export const periodExpenseSortFields = ["storeName", "total"];
