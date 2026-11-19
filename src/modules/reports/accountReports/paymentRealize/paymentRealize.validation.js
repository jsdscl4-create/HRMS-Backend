import { z } from "zod";
import {
  paymentRealizeDefaultLimit,
  paymentRealizeMaxLimit,
  paymentRealizeSortFields,
  paymentRealizeVoucherTypes,
} from "../../../../constants/PaymentRealize.constants.js";

const day = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

const objectId = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, "Invalid id");

const accountId = z.preprocess((value) => {
  if (value == null || value === "") return null;
  const text = String(value).trim();
  if (!text || text.toLowerCase() === "all") return null;
  return text;
}, z.union([objectId, z.null()]).default(null));

const storeId = z.preprocess((value) => {
  if (value == null || value === "") return null;
  const text = String(value).trim();
  if (!text || text.toLowerCase() === "all") return null;
  if (text === "0") return "0";
  return text;
}, z.union([objectId, z.literal("0"), z.null()]).default(null));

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
  accountId: accountId,
  storeId: storeId,
  voucherType: z.enum(paymentRealizeVoucherTypes).default("All"),
  search: z.string().trim().max(120).default(""),
  printedBy: z.string().trim().max(120).default(""),
};

export const paymentRealizeQuerySchema = z
  .object({
    ...filters,
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(paymentRealizeMaxLimit)
      .default(paymentRealizeDefaultLimit),
    sortBy: z.enum(paymentRealizeSortFields).default("date"),
    sortDir: z.enum(["asc", "desc"]).default("asc"),
  })
  .transform((value) => ({
    startDate: value.startDate,
    endDate: value.endDate,
    accountId: value.accountId,
    storeId: value.storeId,
    voucherType: value.voucherType,
    search: value.search,
    printedBy: value.printedBy,
    page: value.page,
    limit: value.limit,
    sortBy: value.sortBy,
    sortDir: value.sortDir,
  }))
  .superRefine(ordered);

export const paymentRealizeExportSchema = z
  .object({
    ...filters,
    format: z.enum(["xlsx", "csv", "json"]).default("xlsx"),
    sortBy: z.enum(paymentRealizeSortFields).default("date"),
    sortDir: z.enum(["asc", "desc"]).default("asc"),
  })
  .transform((value) => ({
    startDate: value.startDate,
    endDate: value.endDate,
    accountId: value.accountId,
    storeId: value.storeId,
    voucherType: value.voucherType,
    search: value.search,
    printedBy: value.printedBy,
    format: value.format,
    sortBy: value.sortBy,
    sortDir: value.sortDir,
  }))
  .superRefine(ordered);
