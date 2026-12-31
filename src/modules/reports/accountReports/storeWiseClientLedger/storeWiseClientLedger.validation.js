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

export const storeWiseClientLedgerSchema = z
  .object({
    startDate: day.optional(),
    endDate: day.optional(),
    dateFrom: day.optional(),
    dateTo: day.optional(),
    store: z.preprocess(idText, z.string().optional()),
    storeId: z.preprocess(idText, z.string().optional()),
    view: z.preprocess(
      (value) => {
        const text = String(value ?? "Detail").trim();
        return text.toLowerCase() === "summary" ? "Summary" : "Detail";
      },
      z.enum(["Detail", "Summary"]).default("Detail"),
    ),
    printedBy: z.preprocess(idText, z.string().optional()),
  })
  .superRefine((value, ctx) => {
    const startDate = value.startDate || value.dateFrom || "";
    const endDate = value.endDate || value.dateTo || "";
    const storeId = value.storeId || value.store || "";

    if (!storeId || !objectId.safeParse(storeId).success) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Store, start date and end date are required",
        path: ["store"],
      });
    }
    if (!startDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Store, start date and end date are required",
        path: ["startDate"],
      });
    }
    if (!endDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Store, start date and end date are required",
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
  .transform((value) => ({
    startDate: value.startDate || value.dateFrom,
    endDate: value.endDate || value.dateTo,
    storeId: String(value.storeId || value.store || "").trim(),
    view:
      String(value.view || "Detail").toLowerCase() === "summary"
        ? "Summary"
        : "Detail",
    printedBy: String(value.printedBy || "").trim(),
  }));
