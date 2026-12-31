import { z } from "zod";
import { DISTRIBUTOR_STOCK_FLOW_MIN_DATE } from "./distributorStockFlow.service.js";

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

const storesInput = z.preprocess((value) => {
  let list = [];
  if (Array.isArray(value)) {
    list = value.map(idText);
  } else if (value != null && value !== "") {
    list = String(value)
      .split(",")
      .map((item) => item.trim());
  }
  return list.filter(Boolean);
}, z.array(objectId).default([]));

export const distributorStockFlowReportSchema = z
  .object({
    dateFrom: z.string().trim().min(1).optional(),
    dateTo: z.string().trim().min(1).optional(),
    startDate: z.string().trim().min(1).optional(),
    endDate: z.string().trim().min(1).optional(),
    location: z.string().trim().min(1, "Location is required"),
    stores: storesInput,
    store: z.string().trim().optional(),
    Store: z.string().trim().optional(),
    qtyType: z.enum(["box", "carton", "Box", "Carton"]).default("box"),
    damage: z.enum(["Fresh", "Damage", "Both"]).optional().default("Fresh"),
    status: z.string().trim().optional(),
  })
  .superRefine((value, ctx) => {
    const dateFrom = value.dateFrom || value.startDate || "";
    const dateTo = value.dateTo || value.endDate || "";
    if (!dateFrom) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "dateFrom is required",
        path: ["dateFrom"],
      });
    }
    if (!dateTo) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "dateTo is required",
        path: ["dateTo"],
      });
    }
    if (dateFrom && dateFrom < DISTRIBUTOR_STOCK_FLOW_MIN_DATE) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Dates before ${DISTRIBUTOR_STOCK_FLOW_MIN_DATE} are not allowed`,
        path: ["dateFrom"],
      });
    }
    if (dateTo && dateTo < DISTRIBUTOR_STOCK_FLOW_MIN_DATE) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Dates before ${DISTRIBUTOR_STOCK_FLOW_MIN_DATE} are not allowed`,
        path: ["dateTo"],
      });
    }
    if (dateFrom && dateTo && dateFrom > dateTo) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "dateTo must be on or after dateFrom",
        path: ["dateTo"],
      });
    }
    const location = String(value.location || "").trim();
    if (!location || !objectId.safeParse(location).success) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Location is required",
        path: ["location"],
      });
    }
    const fromCsv = String(value.Store || value.store || "")
      .split(",")
      .map((s) => s.trim())
      .filter((id) => objectId.safeParse(id).success);
    const stores =
      Array.isArray(value.stores) && value.stores.length
        ? value.stores
        : fromCsv;
    if (!stores.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "At least one store is required",
        path: ["stores"],
      });
    }
  })
  .transform((value) => {
    const fromCsv = String(value.Store || value.store || "")
      .split(",")
      .map((s) => s.trim())
      .filter((id) => objectId.safeParse(id).success);
    const stores =
      Array.isArray(value.stores) && value.stores.length
        ? [...new Set(value.stores)]
        : fromCsv;
    const dateFrom = value.dateFrom || value.startDate;
    const dateTo = value.dateTo || value.endDate;
    const qtyType = String(value.qtyType || "box").toLowerCase();
    return {
      dateFrom,
      dateTo,
      startDate: dateFrom,
      endDate: dateTo,
      location: value.location || "",
      stores,
      qtyType: qtyType === "carton" ? "carton" : "box",
      damage: value.damage || "Fresh",
      status: value.status || "Post",
    };
  });
