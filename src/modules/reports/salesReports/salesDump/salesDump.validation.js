import { z } from "zod";
import {
  salesDumpDefaultLimit,
  salesDumpExportFormat,
  salesDumpMaxLimit,
} from "../../../../constants/SalesDump.constants.js";

const day = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

const objectId = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, "Invalid id");

const code = z
  .string()
  .trim()
  .min(1)
  .max(20)
  .regex(/^[A-Za-z0-9-]+$/, "Invalid code");

/** Optional list — arrays (POST) or comma separated text (GET). Empty means "all". */
const list = (item) =>
  z.preprocess((value) => {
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
  }, z.array(item));

const toFlag = (value) => value === true || value === "true" || value === "1";

const filters = {
  startDate: day,
  endDate: day,
  storeIds: list(objectId).default([]),
  vendorCodes: list(code).default([]),
  categoryCodes: list(code).default([]),
  brandCodes: list(code).default([]),
  masterSkuCodes: list(code).default([]),
  skuIds: list(objectId).default([]),
  zoneIds: list(objectId).default([]),
  regionIds: list(objectId).default([]),
  orderBookerIds: list(objectId).default([]),
  search: z.string().trim().max(100).default(""),
};

const ordered = (value, ctx) => {
  if (value.startDate > value.endDate) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "endDate must be on or after startDate",
      path: ["endDate"],
    });
  }
};

export const salesDumpQuerySchema = z
  .object({
    ...filters,
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(salesDumpMaxLimit)
      .default(salesDumpDefaultLimit),
    /** Totals cover the whole filtered set, so the client asks for them once (page 1). */
    includeTotals: z.preprocess(toFlag, z.boolean()).optional(),
  })
  .superRefine(ordered);

export const salesDumpExportSchema = z
  .object({
    ...filters,
    format: z
      .enum(Object.values(salesDumpExportFormat))
      .default(salesDumpExportFormat.xlsx),
  })
  .superRefine(ordered);
