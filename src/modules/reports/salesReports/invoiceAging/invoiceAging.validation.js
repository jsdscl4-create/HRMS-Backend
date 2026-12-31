import { z } from "zod";

const objectId = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, "Invalid id");

const day = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

const emptyToUndefined = (value) =>
  value == null || value === "" || value === "all" ? undefined : value;

const idList = z.preprocess((value) => {
  if (Array.isArray(value)) return value.map(String).map((s) => s.trim()).filter(Boolean);
  if (typeof value === "string" && value.trim()) {
    return value
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}, z.array(objectId));

const storeList = idList.pipe(z.array(objectId).min(1, "At least one department is required"));

const boolish = z.preprocess((value) => {
  if (typeof value === "boolean") return value;
  if (value === "true" || value === "Yes" || value === "yes" || value === 1 || value === "1") {
    return true;
  }
  if (value === "false" || value === "No" || value === "no" || value === 0 || value === "0") {
    return false;
  }
  return value;
}, z.boolean());

/** null / "all" = no remarks filter (live "With Remarks"). false = blank only. true = remarked only. */
const remarksFilter = z.preprocess((value) => {
  if (value == null || value === "" || value === "all" || value === "All") return null;
  if (typeof value === "boolean") return value;
  if (value === "true" || value === "Yes" || value === "yes" || value === 1 || value === "1") {
    return true;
  }
  if (value === "false" || value === "No" || value === "no" || value === 0 || value === "0") {
    return false;
  }
  return value;
}, z.boolean().nullable());

export const invoiceAgingSchema = z
  .object({
    startDate: day.optional(),
    endDate: day.optional(),
    dateFrom: day.optional(),
    dateTo: day.optional(),
    stores: storeList.optional(),
    store: z.preprocess(emptyToUndefined, objectId.optional()),
    clients: idList.optional(),
    customers: idList.optional(),
    distributors: idList.optional(),
    separateCheque: boolish.optional().default(false),
    // null/"all" = no filter (live default); false = blank only; true = remarked only
    withRemarks: remarksFilter.optional(),
  })
  .superRefine((value, ctx) => {
    const startDate = value.startDate || value.dateFrom;
    const endDate = value.endDate || value.dateTo;
    if (!startDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "startDate is required",
        path: ["startDate"],
      });
    }
    if (!endDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "endDate is required",
        path: ["endDate"],
      });
    }
    if (startDate && endDate && startDate > endDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "endDate must be on or after startDate",
        path: ["endDate"],
      });
    }
    const stores = value.stores?.length
      ? value.stores
      : value.store
        ? [value.store]
        : [];
    if (!stores.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "stores (department) is required",
        path: ["stores"],
      });
    }
  })
  .transform((value) => ({
    startDate: value.startDate || value.dateFrom,
    endDate: value.endDate || value.dateTo,
    stores: value.stores?.length
      ? value.stores
      : value.store
        ? [value.store]
        : [],
    clients: value.clients?.length
      ? value.clients
      : value.customers?.length
        ? value.customers
        : [],
    distributors: value.distributors?.length ? value.distributors : [],
    separateCheque: value.separateCheque === true,
    withRemarks: value.withRemarks === undefined ? null : value.withRemarks,
  }));
