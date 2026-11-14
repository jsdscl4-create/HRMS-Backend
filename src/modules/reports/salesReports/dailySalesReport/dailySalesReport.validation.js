import { z } from "zod";
import {
  dailySalesReportDefaultLimit,
  dailySalesReportMaxLimit,
  dailySalesReportSortFields,
} from "../../../../constants/DailySalesReport.constants.js";

const day = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

const objectId = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, "Invalid id");

/** Arrays (POST) or comma text (GET). "all" / empty = no id filter. */
const idList = z.preprocess((value) => {
  if (Array.isArray(value)) {
    const list = value.map((entry) => String(entry).trim()).filter(Boolean);
    if (list.some((entry) => entry.toLowerCase() === "all")) return [];
    return list;
  }
  if (typeof value === "string" && value.trim()) {
    if (value.trim().toLowerCase() === "all") return [];
    return value
      .split(",")
      .map((entry) => entry.trim())
      .filter(Boolean)
      .filter((entry) => entry.toLowerCase() !== "all");
  }
  return [];
}, z.array(objectId));

const toFlag = (value) => value === true || value === "true" || value === "1";

const ordered = (value, ctx) => {
  if (value.startDate > value.endDate) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "endDate must be on or after startDate",
      path: ["endDate"],
    });
  }
};

const filters = {
  startDate: day,
  endDate: day,
  storeIds: idList.default([]),
  stores: idList.optional(),
  store: idList.optional(),
  orderBookerIds: idList.default([]),
  orderBooker: idList.optional(),
  search: z.string().trim().max(100).default(""),
};

const pickIds = (value, ...keys) => {
  for (const key of keys) {
    if (Array.isArray(value[key]) && value[key].length) return value[key];
  }
  return [];
};

const requireSelections = (value, ctx) => {
  ordered(value, ctx);
  // Empty orderBookerIds = all sales bookers (no distributors).
  // Empty storeIds = all departments.
};

export const dailySalesReportQuerySchema = z
  .object({
    ...filters,
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(dailySalesReportMaxLimit)
      .default(dailySalesReportDefaultLimit),
    sortBy: z.enum(dailySalesReportSortFields).default("salesInvoiceDate"),
    sortDir: z.enum(["asc", "desc"]).default("asc"),
    includeTotals: z.preprocess(toFlag, z.boolean()).optional(),
  })
  .transform((value) => ({
    startDate: value.startDate,
    endDate: value.endDate,
    storeIds: pickIds(value, "storeIds", "stores", "store"),
    orderBookerIds: pickIds(value, "orderBookerIds", "orderBooker"),
    search: value.search,
    page: value.page,
    limit: value.limit,
    sortBy: value.sortBy,
    sortDir: value.sortDir,
    includeTotals: value.includeTotals,
  }))
  .superRefine(requireSelections);

export const dailySalesReportExportSchema = z
  .object({
    ...filters,
    format: z.enum(["xlsx", "csv", "json"]).default("xlsx"),
    sortBy: z.enum(dailySalesReportSortFields).default("salesInvoiceDate"),
    sortDir: z.enum(["asc", "desc"]).default("asc"),
  })
  .transform((value) => ({
    startDate: value.startDate,
    endDate: value.endDate,
    storeIds: pickIds(value, "storeIds", "stores", "store"),
    orderBookerIds: pickIds(value, "orderBookerIds", "orderBooker"),
    search: value.search,
    format: value.format,
    sortBy: value.sortBy,
    sortDir: value.sortDir,
  }))
  .superRefine(requireSelections);
