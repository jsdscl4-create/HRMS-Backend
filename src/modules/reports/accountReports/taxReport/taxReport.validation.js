import { z } from "zod";

const day = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

const objectId = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, "Invalid id");

const idList = z.preprocess((value) => {
  if (Array.isArray(value)) {
    return value.map(String).map((s) => s.trim()).filter(Boolean);
  }
  if (typeof value === "string" && value.trim()) {
    return value
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}, z.array(objectId));

export const taxReportSchema = z
  .object({
    startDate: day.optional(),
    endDate: day.optional(),
    dateFrom: day.optional(),
    dateTo: day.optional(),
    storeIds: idList.optional().default([]),
    store: idList.optional().default([]),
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
  })
  .transform((value) => {
    const storeIds = [
      ...(value.storeIds || []),
      ...(value.store || []),
    ].map(String);
    return {
      startDate: value.startDate || value.dateFrom,
      endDate: value.endDate || value.dateTo,
      storeIds: [...new Set(storeIds)],
    };
  });
