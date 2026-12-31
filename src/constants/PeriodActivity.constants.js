export {
  accountSummaryStages as periodActivityStages,
  normalizeAccountSummaryStage as normalizePeriodActivityStage,
  stageNumberOf,
} from "./AccountSummary.constants.js";

export const periodActivityDefaultLimit = 50;
export const periodActivityMaxLimit = 200;

export const periodActivityMonthLabels = [
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
];

export const periodActivitySortFields = [
  "accountCode",
  "accountName",
  "total",
];

export const HEAD_OFFICE_STORE_ID = "none";
export const HEAD_OFFICE_STORE_NAME = "Head Office";
