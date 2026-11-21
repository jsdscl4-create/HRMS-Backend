import { z } from "zod";
import {
  accountSummaryDefaultLimit,
  accountSummaryMaxLimit,
  accountSummarySortFields,
  accountSummaryStages,
  normalizeAccountSummaryStage,
} from "../../../../constants/AccountSummary.constants.js";

const day = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

const optionalText = z.preprocess((value) => {
  if (value == null) return "";
  return String(value).trim();
}, z.string().max(80).default(""));

const boolish = z.preprocess((value) => {
  if (typeof value === "boolean") return value;
  const text = String(value ?? "").trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(text)) return true;
  return false;
}, z.boolean().default(false));

const stageField = z.preprocess(
  (value) => normalizeAccountSummaryStage(value),
  z.enum(accountSummaryStages),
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
  stage: stageField.default("Stage4"),
  fromAccountCode: optionalText,
  toAccountCode: optionalText,
  storeIds: storeIdsField,
  search: z.string().trim().max(120).default(""),
  includeZeroAccounts: boolish,
  printedBy: z.string().trim().max(120).default(""),
};

export const accountSummaryQuerySchema = z
  .object({
    ...filters,
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(accountSummaryMaxLimit)
      .default(accountSummaryDefaultLimit),
    sortBy: z.enum(accountSummarySortFields).default("accountCode"),
    sortDir: z.enum(["asc", "desc"]).default("asc"),
  })
  .superRefine(ordered);

export const accountSummaryExportSchema = z
  .object({
    ...filters,
    format: z.enum(["xlsx", "csv", "json"]).default("xlsx"),
    sortBy: z.enum(accountSummarySortFields).default("accountCode"),
    sortDir: z.enum(["asc", "desc"]).default("asc"),
  })
  .superRefine(ordered);
