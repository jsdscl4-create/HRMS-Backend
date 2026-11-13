import { z } from "zod";
import {
  voucherInvoiceRefDefaultLimit,
  voucherInvoiceRefDefaultSort,
  voucherInvoiceRefMaxLimit,
  voucherInvoiceRefSortFields,
} from "../../../../constants/VoucherInvoiceRef.constants.js";

const day = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

const objectId = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, "Invalid id");

/** Arrays (POST) or comma text (GET). Empty means the caller did not pick stores. */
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
  // Spec also accepts `store`; we take either and normalise to `stores`.
  stores: idList.default([]),
  store: idList.optional(),
  search: z.string().trim().max(100).default(""),
};

export const voucherInvoiceRefQuerySchema = z
  .object({
    ...filters,
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(voucherInvoiceRefMaxLimit)
      .default(voucherInvoiceRefDefaultLimit),
    sortBy: z
      .enum(voucherInvoiceRefSortFields)
      .default(voucherInvoiceRefDefaultSort.sortBy),
    sortDir: z.enum(["asc", "desc"]).default(voucherInvoiceRefDefaultSort.sortDir),
    includeTotals: z.preprocess(toFlag, z.boolean()).optional(),
  })
  .transform((value) => ({
    ...value,
    stores: value.stores.length ? value.stores : value.store || [],
  }))
  .superRefine(ordered);

export const voucherInvoiceRefExportSchema = z
  .object({
    ...filters,
    format: z.enum(["xlsx", "csv", "json"]).default("xlsx"),
    sortBy: z
      .enum(voucherInvoiceRefSortFields)
      .default(voucherInvoiceRefDefaultSort.sortBy),
    sortDir: z.enum(["asc", "desc"]).default(voucherInvoiceRefDefaultSort.sortDir),
  })
  .transform((value) => ({
    ...value,
    stores: value.stores.length ? value.stores : value.store || [],
  }))
  .superRefine(ordered);
