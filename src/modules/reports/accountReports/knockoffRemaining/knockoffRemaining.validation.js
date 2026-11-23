import { z } from "zod";
import {
  knockoffRemainingDefaultLimit,
  knockoffRemainingDefaultMinOpen,
  knockoffRemainingMaxLimit,
  knockoffRemainingSortFields,
} from "../../../../constants/KnockoffRemaining.constants.js";

const day = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

const optionalDay = z.preprocess((value) => {
  if (value == null || value === "") return null;
  const text = String(value).trim();
  return text || null;
}, z.union([day, z.null()]).default(null));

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

const ordered = (value, ctx) => {
  if (value.startDate && value.endDate && value.startDate > value.endDate) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "endDate must be on or after startDate",
      path: ["endDate"],
    });
  }
};

const filters = {
  startDate: optionalDay,
  endDate: optionalDay,
  clientId: optionalObjectId,
  storeId: optionalObjectId,
  search: z.string().trim().max(120).default(""),
  minOpenCredit: z.coerce
    .number()
    .min(0)
    .default(knockoffRemainingDefaultMinOpen),
  printedBy: z.string().trim().max(120).default(""),
};

export const knockoffRemainingQuerySchema = z
  .object({
    ...filters,
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(knockoffRemainingMaxLimit)
      .default(knockoffRemainingDefaultLimit),
    sortBy: z.enum(knockoffRemainingSortFields).default("voucherDate"),
    sortDir: z.enum(["asc", "desc"]).default("asc"),
  })
  .superRefine(ordered);

export const knockoffRemainingExportSchema = z
  .object({
    ...filters,
    format: z.enum(["xlsx", "csv", "json"]).default("xlsx"),
    sortBy: z.enum(knockoffRemainingSortFields).default("voucherDate"),
    sortDir: z.enum(["asc", "desc"]).default("asc"),
  })
  .superRefine(ordered);
