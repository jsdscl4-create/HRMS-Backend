import { z } from "zod";

const day = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

const objectId = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, "Invalid id");

const emptyToUndefined = (value) =>
  value == null || value === "" || value === "all" ? undefined : value;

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

const viewEnum = z.enum(["Detail", "ProductSummary", "Summary"]);

export const dcReportSchema = z
  .object({
    startDate: day.optional(),
    endDate: day.optional(),
    dateFrom: day.optional(),
    dateTo: day.optional(),
    view: z.preprocess(
      (value) => {
        const text = String(value || "Detail").trim();
        if (text === "Product Summary" || text === "productSummary") {
          return "ProductSummary";
        }
        if (text === "summary") return "Summary";
        if (text === "detail") return "Detail";
        return text || "Detail";
      },
      viewEnum.default("Detail"),
    ),
    status: z.preprocess(
      (value) => String(value ?? "Delivered").trim() || "Delivered",
      z.string().min(1),
    ),
    products: idList.optional().default([]),
    distributors: idList.optional().default([]),
    location: z.preprocess(emptyToUndefined, objectId.optional()),
    locationId: z.preprocess(emptyToUndefined, objectId.optional()),
    store: z.preprocess(emptyToUndefined, objectId.optional()),
    city: z.preprocess(emptyToUndefined, objectId.optional()),
  })
  .superRefine((value, ctx) => {
    const startDate = value.startDate || value.dateFrom || "";
    const endDate = value.endDate || value.dateTo || "";
    const location = value.location || value.locationId || "";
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
    if (!location) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Location is required",
        path: ["location"],
      });
    }
  })
  .transform((value) => ({
    startDate: value.startDate || value.dateFrom,
    endDate: value.endDate || value.dateTo,
    view: value.view || "Detail",
    status: value.status || "Delivered",
    products: value.products || [],
    distributors: value.distributors || [],
    location: value.location || value.locationId || "",
    store: value.store || "",
    city: value.city || "",
  }));
