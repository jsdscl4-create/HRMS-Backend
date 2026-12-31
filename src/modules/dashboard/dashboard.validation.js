import { z } from "zod";

const ymd = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD")
  .optional();

export const investmentReportGenerateSchema = z
  .object({
    startDate: ymd,
    endDate: ymd,
    force: z.boolean().optional().default(false),
  })
  .passthrough();

export const investmentReportExportSchema = z
  .object({
    startDate: ymd,
    endDate: ymd,
    force: z.boolean().optional(),
    rows: z.array(z.any()).optional(),
  })
  .passthrough();
