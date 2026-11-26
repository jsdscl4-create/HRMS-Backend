import { z } from "zod";
import {
  periodExpenseDefaultLimit,
  periodExpenseMaxLimit,
  periodExpenseSortFields,
} from "../../../../constants/PeriodExpense.constants.js";

const day = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

const optionalText = z.preprocess((value) => {
  if (value == null) return "";
  return String(value).trim();
}, z.string().max(120).default(""));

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
  yearLabel: optionalText,
  search: z.string().trim().max(120).default(""),
  printedBy: z.string().trim().max(120).default(""),
};

export const periodExpenseQuerySchema = z
  .object({
    ...filters,
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(periodExpenseMaxLimit)
      .default(periodExpenseDefaultLimit),
    sortBy: z.enum(periodExpenseSortFields).default("storeName"),
    sortDir: z.enum(["asc", "desc"]).default("asc"),
  })
  .superRefine(ordered);

export const periodExpenseExportSchema = z
  .object({
    ...filters,
    format: z.enum(["xlsx", "csv", "json"]).default("xlsx"),
    sortBy: z.enum(periodExpenseSortFields).default("storeName"),
    sortDir: z.enum(["asc", "desc"]).default("asc"),
  })
  .superRefine(ordered);
