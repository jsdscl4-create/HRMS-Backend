import { z } from "zod";
import {
  imbalanceVoucherTypes,
  imbalanceVouchersDefaultLimit,
  imbalanceVouchersMaxLimit,
  imbalanceVouchersSortFields,
} from "../../../../constants/ImbalanceVouchers.constants.js";

const day = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

const objectId = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, "Invalid id");

const optionalObjectId = z.preprocess((value) => {
  if (value == null || value === "") return null;
  const text = String(value).trim();
  if (!text || text.toLowerCase() === "all") return null;
  return text;
}, z.union([objectId, z.null()]).default(null));

const optionalVoucherType = z.preprocess((value) => {
  if (value == null || value === "") return null;
  const text = String(value).trim();
  if (!text || text.toLowerCase() === "all") return null;
  return text;
}, z.union([z.enum(imbalanceVoucherTypes), z.null()]).default(null));

const ordered = (value, ctx) => {
  if (!value.startDate) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "startDate is required",
      path: ["startDate"],
    });
  }
  if (!value.endDate) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "endDate is required",
      path: ["endDate"],
    });
  }
  if (value.startDate && value.endDate && value.startDate > value.endDate) {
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
  voucherType: optionalVoucherType,
  storeId: optionalObjectId,
  search: z.string().trim().max(120).default(""),
};

export const imbalanceVouchersQuerySchema = z
  .object({
    ...filters,
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(imbalanceVouchersMaxLimit)
      .default(imbalanceVouchersDefaultLimit),
    sortBy: z.enum(imbalanceVouchersSortFields).default("voucherDate"),
    sortDir: z.enum(["asc", "desc"]).default("asc"),
  })
  .superRefine(ordered);

export const imbalanceVouchersExportSchema = z
  .object({
    ...filters,
    format: z.enum(["xlsx"]).default("xlsx"),
    sortBy: z.enum(imbalanceVouchersSortFields).default("voucherDate"),
    sortDir: z.enum(["asc", "desc"]).default("asc"),
  })
  .superRefine(ordered);
