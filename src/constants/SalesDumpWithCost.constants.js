import { salesDumpColumns } from "./SalesDump.constants.js";

/** The rate table is rebuilt at most this often per (end date + stores). */
export const salesDumpWithCostRatesTtlMs = 5 * 60 * 1000;

/** Brands flagged "yes" charge this share (%) of the line gross as marketing expense. */
export const salesDumpMarketingPercent = 2;
export const salesDumpMarketingFlag = "yes";

export const salesDumpWithCostFileName = "Sales_Dump_Data_With_Cost";
export const salesDumpWithCostSheetName = "Product Wise Summary With Cost";

/** Summed on the server on top of the Sales Dump totals. */
export const salesDumpWithCostTotalKeys = [
  "claimedScheme",
  "unclaimedScheme",
  "cost",
  "marketingExpense",
];

/** Footer cells that stay blank (a rate or a percent cannot be added up). */
export const salesDumpWithCostBlankTotals = ["avgRate", "discountPercent"];

const amount = (key, header) => ({ key, header, numeric: true });

const schemeAt = salesDumpColumns.findIndex((column) => column.key === "scheme");

/** Sales Dump columns with the two scheme columns after Scheme and the cost block at the end. */
export const salesDumpWithCostColumns = [
  ...salesDumpColumns.slice(0, schemeAt + 1),
  amount("claimedScheme", "Claimed Scheme"),
  amount("unclaimedScheme", "Unclaimed Scheme"),
  ...salesDumpColumns.slice(schemeAt + 1),
  amount("avgRate", "Avg Rate"),
  amount("discountPercent", "Discount %"),
  amount("cost", "Cost"),
  amount("marketingExpense", "Marketing Expense"),
];

