import { z } from "zod";

const day = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

const idText = (value) => {
  if (value == null || value === "") return "";
  if (typeof value === "object") {
    return String(value.value ?? value._id ?? "").trim();
  }
  return String(value).trim();
};

const objectId = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, "Invalid id");

export const reconciliationReportQuerySchema = z
  .object({
    startDate: day.optional(),
    endDate: day.optional(),
    dateFrom: day.optional(),
    dateTo: day.optional(),
    accountId: z.preprocess(idText, z.string().optional()),
    Account: z.preprocess(idText, z.string().optional()),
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
    const accountId = value.accountId || value.Account || "";
    if (accountId && !objectId.safeParse(accountId).success) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Invalid accountId",
        path: ["accountId"],
      });
    }
  })
  .transform((value) => ({
    startDate: value.startDate || value.dateFrom,
    endDate: value.endDate || value.dateTo,
    accountId: value.accountId || value.Account || "",
  }));
