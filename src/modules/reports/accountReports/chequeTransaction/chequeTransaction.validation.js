import { z } from "zod";
import {
  chequeTransactionDateTypes,
  chequeTransactionDefaultLimit,
  chequeTransactionMaxLimit,
  chequeTransactionSortFields,
  chequeTransactionStatuses,
} from "../../../../constants/ChequeTransaction.constants.js";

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

const boolish = z.preprocess((value) => {
  if (typeof value === "boolean") return value;
  const text = String(value ?? "").trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(text)) return true;
  if (["0", "false", "no", "off", ""].includes(text)) return false;
  return false;
}, z.boolean().default(false));

const ordered = (value, ctx) => {
  if (value.startDate > value.endDate) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "endDate must be on or after startDate",
      path: ["endDate"],
    });
  }
};

const optionalText = z.preprocess((value) => {
  if (value == null) return null;
  const text = String(value).trim();
  return text || null;
}, z.union([z.string().max(120), z.null()]).default(null));

const filters = {
  startDate: day,
  endDate: day,
  dateType: z.enum(chequeTransactionDateTypes).default("ChqDate"),
  storeId: optionalObjectId,
  storeName: optionalText,
  status: z.enum(chequeTransactionStatuses).default("All"),
  merge: boolish,
  search: z.string().trim().max(120).default(""),
  printedBy: z.string().trim().max(120).default(""),
};

export const chequeTransactionQuerySchema = z
  .object({
    ...filters,
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(chequeTransactionMaxLimit)
      .default(chequeTransactionDefaultLimit),
    sortBy: z.enum(chequeTransactionSortFields).default("chqDate"),
    sortDir: z.enum(["asc", "desc"]).default("asc"),
  })
  .superRefine(ordered);

export const chequeTransactionExportSchema = z
  .object({
    ...filters,
    format: z.enum(["xlsx", "csv", "json"]).default("xlsx"),
    sortBy: z.enum(chequeTransactionSortFields).default("chqDate"),
    sortDir: z.enum(["asc", "desc"]).default("asc"),
  })
  .superRefine(ordered);
