import { z } from "zod";

const day = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

const optDay = z.preprocess((value) => {
  const text = String(value ?? "").trim();
  return text || undefined;
}, day.optional());

export const investmentReportBetweenSchema = z
  .object({
    startDate: day.optional(),
    endDate: day.optional(),
    dateFrom: day.optional(),
    dateTo: day.optional(),
    baseDate: optDay,
  })
  .superRefine((value, ctx) => {
    const startDate = value.startDate || value.dateFrom || "";
    const endDate = value.endDate || value.dateTo || "";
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
    // No max-day cap — old JS-ERP Between allowed full FY ranges (e.g. Jul–Nov).
  })
  .transform((value) => ({
    startDate: value.startDate || value.dateFrom,
    endDate: value.endDate || value.dateTo,
    baseDate: value.baseDate || "",
  }));
