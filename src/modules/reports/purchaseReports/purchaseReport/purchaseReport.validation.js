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

const optionalObjectId = z.preprocess(
  emptyToUndefined,
  objectId.optional(),
);

const optionalPostStatus = z.preprocess((value) => {
  if (value == null || value === "" || value === "all" || value === "both") {
    return undefined;
  }
  if (value === true || value === "true" || value === "posted") return true;
  if (value === false || value === "false" || value === "unposted") return false;
  return value;
}, z.boolean().optional());

const optionalType = z.preprocess(
  emptyToUndefined,
  z.enum(["RC", "Invoice"]).optional(),
);

export const purchaseReportSchema = z
  .object({
    /** Preferred (same as old dump API). */
    startDate: day.optional(),
    endDate: day.optional(),
    /** Aliases used by other reports. */
    dateFrom: day.optional(),
    dateTo: day.optional(),
    vendor: optionalObjectId,
    store: optionalObjectId,
    location: optionalObjectId,
    postStatus: optionalPostStatus,
    type: optionalType,
    /** detail | summary | summaryWithKg | productSummary */
    summary: z
      .enum(["detail", "summary", "summaryWithKg", "productSummary"])
      .optional(),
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
    // Location required so multi-location stores (e.g. PCL) can be scoped.
    if (!value.location) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "location is required",
        path: ["location"],
      });
    }
    if (!value.store) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "store is required",
        path: ["store"],
      });
    }
  })
  .transform((value) => {
    const startDate = value.startDate || value.dateFrom;
    const endDate = value.endDate || value.dateTo;
    return {
      startDate,
      endDate,
      vendor: value.vendor ?? "",
      store: value.store,
      location: value.location ?? "",
      postStatus: value.postStatus ?? "",
      type: value.type ?? "",
      summary: value.summary || "detail",
    };
  });
