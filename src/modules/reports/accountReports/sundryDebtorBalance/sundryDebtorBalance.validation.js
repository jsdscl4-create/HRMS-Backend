import { z } from "zod";
import {
  sundryDebtorBalanceDefaultLimit,
  sundryDebtorBalanceMaxLimit,
  sundryDebtorBalanceSortFields,
} from "../../../../constants/SundryDebtorBalance.constants.js";

const day = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

const objectId = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, "Invalid id");

const idList = z.preprocess((value) => {
  if (Array.isArray(value)) {
    return value.map((entry) => String(entry).trim()).filter(Boolean);
  }
  if (typeof value === "string" && value.trim()) {
    return value
      .split(",")
      .map((entry) => entry.trim())
      .filter(Boolean);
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
  distributorIds: idList.default([]),
  regionIds: idList.default([]),
  cityIds: idList.default([]),
  zoneIds: idList.default([]),
  orderBookerIds: idList.default([]),
  groupIds: idList.default([]),
  search: z.string().trim().max(120).default(""),
};

const pickIds = (value, ...keys) => {
  for (const key of keys) {
    if (Array.isArray(value[key]) && value[key].length) return value[key];
  }
  return [];
};

export const sundryDebtorBalanceQuerySchema = z
  .object({
    ...filters,
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(sundryDebtorBalanceMaxLimit)
      .default(sundryDebtorBalanceDefaultLimit),
    sortBy: z.enum(sundryDebtorBalanceSortFields).default("accountName"),
    sortDir: z.enum(["asc", "desc"]).default("asc"),
    includeTotals: z.preprocess(toFlag, z.boolean()).optional(),
  })
  .transform((value) => ({
    startDate: value.startDate,
    endDate: value.endDate,
    distributorIds: pickIds(value, "distributorIds"),
    regionIds: pickIds(value, "regionIds"),
    cityIds: pickIds(value, "cityIds"),
    zoneIds: pickIds(value, "zoneIds"),
    orderBookerIds: pickIds(value, "orderBookerIds"),
    groupIds: pickIds(value, "groupIds"),
    search: value.search,
    page: value.page,
    limit: value.limit,
    sortBy: value.sortBy,
    sortDir: value.sortDir,
    includeTotals: value.includeTotals,
  }))
  .superRefine(ordered);

export const sundryDebtorBalanceExportSchema = z
  .object({
    ...filters,
    format: z.enum(["xlsx", "csv", "json"]).default("xlsx"),
    sortBy: z.enum(sundryDebtorBalanceSortFields).default("accountName"),
    sortDir: z.enum(["asc", "desc"]).default("asc"),
  })
  .transform((value) => ({
    startDate: value.startDate,
    endDate: value.endDate,
    distributorIds: pickIds(value, "distributorIds"),
    regionIds: pickIds(value, "regionIds"),
    cityIds: pickIds(value, "cityIds"),
    zoneIds: pickIds(value, "zoneIds"),
    orderBookerIds: pickIds(value, "orderBookerIds"),
    groupIds: pickIds(value, "groupIds"),
    search: value.search,
    format: value.format,
    sortBy: value.sortBy,
    sortDir: value.sortDir,
  }))
  .superRefine(ordered);
