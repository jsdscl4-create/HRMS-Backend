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

const optionalObjectId = z.preprocess(emptyToUndefined, objectId.optional());

const storeList = z.preprocess((value) => {
  if (Array.isArray(value)) return value.filter(Boolean);
  if (typeof value === "string" && value.trim()) return [value.trim()];
  return [];
}, z.array(objectId).min(1, "At least one department is required"));

export const dailySalesReportSchema = z
  .object({
    startDate: day.optional(),
    endDate: day.optional(),
    dateFrom: day.optional(),
    dateTo: day.optional(),
    stores: storeList.optional(),
    store: optionalObjectId,
    orderBooker: optionalObjectId,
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
    orderBooker: value.orderBooker || "",
  }));
