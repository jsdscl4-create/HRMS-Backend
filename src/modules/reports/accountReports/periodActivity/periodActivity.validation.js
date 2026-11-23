import { z } from "zod";
import {
  periodActivityDefaultLimit,
  periodActivityMaxLimit,
  periodActivitySortFields,
  periodActivityStages,
  normalizePeriodActivityStage,
} from "../../../../constants/PeriodActivity.constants.js";

const day = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

const optionalText = z.preprocess((value) => {
  if (value == null) return "";
  return String(value).trim();
}, z.string().max(120).default(""));

const stageField = z.preprocess(
  (value) => normalizePeriodActivityStage(value),
  z.enum(periodActivityStages),
);

const storeIdsField = z.preprocess((value) => {
  if (Array.isArray(value)) return value.map(String).filter(Boolean);
  if (value == null || value === "") return [];
  if (typeof value === "string") {
    return value
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);
  }
  return [];
}, z.array(z.string()).default([]));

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
  stage: stageField.default("Stage4"),
  fromAccountCode: optionalText,
  toAccountCode: optionalText,
  storeIds: storeIdsField,
  search: z.string().trim().max(120).default(""),
  printedBy: z.string().trim().max(120).default(""),
};

export const periodActivityQuerySchema = z
  .object({
    ...filters,
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(periodActivityMaxLimit)
      .default(periodActivityDefaultLimit),
    sortBy: z.enum(periodActivitySortFields).default("accountCode"),
    sortDir: z.enum(["asc", "desc"]).default("asc"),
  })
  .superRefine(ordered);

export const periodActivityExportSchema = z
  .object({
    ...filters,
    format: z.enum(["xlsx", "csv", "json"]).default("xlsx"),
    sortBy: z.enum(periodActivitySortFields).default("accountCode"),
    sortDir: z.enum(["asc", "desc"]).default("asc"),
  })
  .superRefine(ordered);
