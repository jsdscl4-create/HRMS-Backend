import { z } from "zod";

const objectId = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, "Invalid id");

const day = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

const emptyToUndefined = (value) =>
  value == null || value === "" || value === "all" ? undefined : value;

const optionalObjectId = z.preprocess(emptyToUndefined, objectId.optional());

const summaryEnum = z.enum([
  "orderBookerWise",
  "customerWise",
  "customerWiseNew",
  "productWise",
  "invoiceWise",
  "invoiceWiseWithGst",
  "productAndClientWise",
  "regionAndCityWise",
]);

export const saleInvoiceSummarySchema = z
  .object({
    startDate: day.optional(),
    endDate: day.optional(),
    dateFrom: day.optional(),
    dateTo: day.optional(),
    store: optionalObjectId,
    location: optionalObjectId,
    /** invoiceWise is the legacy SalesinvoiceSummry behaviour */
    summary: summaryEnum.optional(),
  })
  .superRefine((value, ctx) => {
    const startDate = value.startDate || value.dateFrom;
    const endDate = value.endDate || value.dateTo;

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
    if (!value.store) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "store (department) is required",
        path: ["store"],
      });
    }
  })
  .transform((value) => ({
    startDate: value.startDate || value.dateFrom,
    endDate: value.endDate || value.dateTo,
    store: value.store,
    location: value.location ?? "",
    summary: value.summary || "invoiceWise",
  }));
