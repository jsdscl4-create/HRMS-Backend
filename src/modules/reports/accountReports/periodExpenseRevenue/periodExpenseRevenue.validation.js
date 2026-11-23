import { z } from "zod";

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

export const periodExpenseRevenueQuerySchema = z
  .object({
    ...filters,
  })
  .superRefine(ordered);

export const periodExpenseRevenueExportSchema = z
  .object({
    ...filters,
    format: z.enum(["xlsx", "csv", "json"]).default("xlsx"),
  })
  .superRefine(ordered);
