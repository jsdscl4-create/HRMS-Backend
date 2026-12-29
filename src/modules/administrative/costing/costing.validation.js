import { z } from "zod";

const day = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

const storeId = z.preprocess((value) => {
  if (value == null) return undefined;
  const text = String(value).trim();
  return text || undefined;
}, z.string().regex(/^[a-fA-F0-9]{24}$/, "Invalid Store id").optional());

const boolish = z.preprocess((value) => {
  if (value === true || value === false) return value;
  if (value == null || value === "") return undefined;
  const text = String(value).trim().toLowerCase();
  if (["1", "true", "yes", "y"].includes(text)) return true;
  if (["0", "false", "no", "n"].includes(text)) return false;
  return value;
}, z.boolean().optional());

export const costingRatesQuerySchema = z
  .object({
    endDate: day,
    startDate: day.optional(),
    Store: storeId,
    store: storeId,
    ByTpPurchase: boolish,
    byTpPurchase: boolish,
    Distributor: boolish,
  })
  .transform((value) => ({
    endDate: value.endDate,
    startDate: value.startDate,
    Store: value.Store || value.store,
    ByTpPurchase: value.ByTpPurchase ?? value.byTpPurchase,
    Distributor: value.Distributor,
  }));

export const costingAvgRateQuerySchema = costingRatesQuerySchema;

export const costingReportQuerySchema = z
  .object({
    endDate: day,
    Store: storeId,
    store: storeId,
  })
  .transform((value) => ({
    endDate: value.endDate,
    Store: value.Store || value.store,
  }));

export const costingRecalculateBodySchema = z
  .object({
    startDate: day,
    endDate: day,
    Store: storeId,
    store: storeId,
    Distributor: boolish,
    ByTpPurchase: boolish,
    byTpPurchase: boolish,
  })
  .superRefine((value, ctx) => {
    if (value.startDate > value.endDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "endDate must be on or after startDate",
        path: ["endDate"],
      });
    }
  })
  .transform((value) => ({
    startDate: value.startDate,
    endDate: value.endDate,
    Store: value.Store || value.store,
    Distributor: value.Distributor,
    ByTpPurchase: value.ByTpPurchase ?? value.byTpPurchase,
  }));

const pageNumber = z.preprocess((value) => {
  if (value == null || value === "") return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : value;
}, z.number().int().positive().optional());

export const costingVerifyQuerySchema = z
  .object({
    startDate: day,
    endDate: day,
    Store: storeId,
    store: storeId,
    Distributor: boolish,
    severity: z.preprocess(
      (value) => String(value ?? "").trim(),
      z.string().optional(),
    ),
    type: z.preprocess(
      (value) => String(value ?? "").trim(),
      z.string().optional(),
    ),
    page: pageNumber,
    limit: pageNumber,
    includeLines: boolish,
    all: boolish,
  })
  .superRefine((value, ctx) => {
    if (value.startDate > value.endDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "endDate must be on or after startDate",
        path: ["endDate"],
      });
    }
  })
  .transform((value) => ({
    startDate: value.startDate,
    endDate: value.endDate,
    Store: value.Store || value.store,
    Distributor: value.Distributor,
    severity: value.severity || "",
    type: value.type || "",
    page: value.page || 1,
    limit: value.all ? 0 : value.limit || 50,
    includeLines: value.all ? false : value.includeLines !== false,
    all: Boolean(value.all),
  }));

export const costingRecalculateWithRatesBodySchema = z
  .object({
    startDate: day,
    endDate: day,
    Store: storeId,
    store: storeId,
    Distributor: boolish,
    ByTpPurchase: boolish,
    byTpPurchase: boolish,
    rateData: z.array(z.record(z.any())).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.startDate > value.endDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "endDate must be on or after startDate",
        path: ["endDate"],
      });
    }
    const byTp = value.ByTpPurchase ?? value.byTpPurchase;
    if (!byTp && !(Array.isArray(value.rateData) && value.rateData.length)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "No rate data provided. Please load Avg Rate Report first.",
        path: ["rateData"],
      });
    }
  })
  .transform((value) => ({
    startDate: value.startDate,
    endDate: value.endDate,
    Store: value.Store || value.store,
    Distributor: value.Distributor,
    ByTpPurchase: value.ByTpPurchase ?? value.byTpPurchase,
    rateData: value.rateData || [],
  }));
