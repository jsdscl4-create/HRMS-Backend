import { z } from "zod";
import {
  rcReportDefaultLimit,
  rcReportMaxLimit,
  rcReportSortFields,
} from "../../../constants/RcReport.constants.js";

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

const optionalId = z.preprocess((value) => {
  if (value == null || value === "" || value === "All" || value === "all") {
    return null;
  }
  return String(value).trim();
}, objectId.nullable().optional());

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
  productIds: idList.default([]),
  vendorIds: idList.default([]),
  locationId: optionalId,
  storeId: optionalId,
  location: optionalId,
  store: optionalId,
  status: z.union([z.string(), z.boolean()]).default("Both"),
  search: z.string().trim().max(120).default(""),
};

const pickOptional = (value, ...keys) => {
  for (const key of keys) {
    if (value[key]) return value[key];
  }
  return null;
};

export const rcReportQuerySchema = z
  .object({
    ...filters,
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(rcReportMaxLimit)
      .default(rcReportDefaultLimit),
    sortBy: z.enum(rcReportSortFields).default("invoice"),
    sortDir: z.enum(["asc", "desc"]).default("asc"),
  })
  .transform((value) => ({
    startDate: value.startDate,
    endDate: value.endDate,
    productIds: value.productIds,
    vendorIds: value.vendorIds,
    locationId: pickOptional(value, "locationId", "location"),
    storeId: pickOptional(value, "storeId", "store"),
    status: value.status ?? "Both",
    search: value.search,
    page: value.page,
    limit: value.limit,
    sortBy: value.sortBy,
    sortDir: value.sortDir,
  }))
  .superRefine(ordered);

export const rcReportExportSchema = z
  .object({
    ...filters,
    format: z.enum(["xlsx", "csv", "json"]).default("xlsx"),
    sortBy: z.enum(rcReportSortFields).default("invoice"),
    sortDir: z.enum(["asc", "desc"]).default("asc"),
  })
  .transform((value) => ({
    startDate: value.startDate,
    endDate: value.endDate,
    productIds: value.productIds,
    vendorIds: value.vendorIds,
    locationId: pickOptional(value, "locationId", "location"),
    storeId: pickOptional(value, "storeId", "store"),
    status: value.status ?? "Both",
    search: value.search,
    format: value.format,
    sortBy: value.sortBy,
    sortDir: value.sortDir,
  }))
  .superRefine(ordered);
