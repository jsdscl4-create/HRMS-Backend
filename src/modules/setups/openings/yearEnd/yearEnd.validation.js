import { z } from "zod";

const day = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

const boolish = (value) => {
  if (value === true || value === false) return value;
  const text = String(value ?? "")
    .trim()
    .toLowerCase();
  if (["1", "true", "yes", "y"].includes(text)) return true;
  if (["0", "false", "no", "n"].includes(text)) return false;
  return undefined;
};

export const yearEndPreviewQuerySchema = z
  .object({
    oldStartDate: day.optional(),
    oldEndDate: day.optional(),
    startDate: day.optional(),
    endDate: day.optional(),
    DateStart: day.optional(),
    DateEnd: day.optional(),
  })
  .superRefine((value, ctx) => {
    const oldStartDate =
      value.oldStartDate || value.startDate || value.DateStart || "";
    const oldEndDate = value.oldEndDate || value.endDate || value.DateEnd || "";
    if (!oldStartDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "oldStartDate is required",
        path: ["oldStartDate"],
      });
    }
    if (!oldEndDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "oldEndDate is required",
        path: ["oldEndDate"],
      });
    }
    if (oldStartDate && oldEndDate && oldStartDate > oldEndDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "oldEndDate must be on or after oldStartDate",
        path: ["oldEndDate"],
      });
    }
  })
  .transform((value) => ({
    oldStartDate: value.oldStartDate || value.startDate || value.DateStart,
    oldEndDate: value.oldEndDate || value.endDate || value.DateEnd,
  }));

export const yearEndCommitBodySchema = z
  .object({
    oldStartDate: day,
    oldEndDate: day,
    confirm: z.preprocess(boolish, z.boolean()),
    vendorOpeningData: z.array(z.any()).optional(),
    sundryCreditorAccountData: z.array(z.any()).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.oldStartDate > value.oldEndDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "oldEndDate must be on or after oldStartDate",
        path: ["oldEndDate"],
      });
    }
    if (value.confirm !== true) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "confirm must be true to run Year End",
        path: ["confirm"],
      });
    }
  })
  .transform((value) => ({
    oldStartDate: value.oldStartDate,
    oldEndDate: value.oldEndDate,
    confirm: true,
    vendorOpeningData: value.vendorOpeningData || [],
    sundryCreditorAccountData: value.sundryCreditorAccountData || [],
  }));
