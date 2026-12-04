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

export const visitReportSchema = z
  .object({
    startDate: day.optional(),
    endDate: day.optional(),
    dateFrom: day.optional(),
    dateTo: day.optional(),
    OrderBooker: z.preprocess(idText, z.string().optional()),
    OrderBookerId: z.preprocess(idText, z.string().optional()),
    orderBookerId: z.preprocess(idText, z.string().optional()),
    printedBy: z.preprocess(idText, z.string().optional()),
  })
  .superRefine((value, ctx) => {
    const startDate = value.startDate || value.dateFrom || "";
    const endDate = value.endDate || value.dateTo || "";
    const orderBookerId =
      value.orderBookerId || value.OrderBookerId || value.OrderBooker || "";

    if (!orderBookerId || !objectId.safeParse(orderBookerId).success) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "OrderBooker, startDate and endDate are required",
        path: ["orderBookerId"],
      });
    }
    if (!startDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "OrderBooker, startDate and endDate are required",
        path: ["startDate"],
      });
    }
    if (!endDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "OrderBooker, startDate and endDate are required",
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
    orderBookerId: String(
      value.orderBookerId || value.OrderBookerId || value.OrderBooker || "",
    ).trim(),
    printedBy: String(value.printedBy || "").trim(),
  }));

export const updateVisitAddressSchema = z
  .object({
    Address: z.preprocess(idText, z.string().optional()),
    location: z.preprocess(idText, z.string().optional()),
    AddressExtracted: z.preprocess(idText, z.string().optional()),
    extracted: z.preprocess(idText, z.string().optional()),
  })
  .superRefine((value, ctx) => {
    const address = value.Address || value.location || "";
    if (!address) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Address is required",
        path: ["Address"],
      });
    }
  })
  .transform((value) => ({
    Address: String(value.Address || value.location || "").trim(),
    AddressExtracted:
      String(value.AddressExtracted || value.extracted || "Ok").trim() ||
      "Ok",
  }));
