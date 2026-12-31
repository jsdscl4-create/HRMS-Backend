import { z } from "zod";

/** Stock Flow report is available from this date onward. */
const STOCK_FLOW_MIN_DATE = "2026-09-15";

/** Accept hex id, or { value/_id }, drop blanks. */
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

const optionalObjectId = z.preprocess((value) => {
  const text = idText(value);
  return text || undefined;
}, objectId.optional());

const qtyType = z.enum(["box", "unit", "carton", "three"]);

/** Accept array, csv string, or option objects; drop blanks. */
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

export const stockFlowReportSchema = z
  .object({
    dateFrom: z.string().trim().min(1).optional(),
    dateTo: z.string().trim().min(1).optional(),
    startDate: z.string().trim().min(1).optional(),
    endDate: z.string().trim().min(1).optional(),
    /** New report ignores location; optional so old FE still works. */
    location: optionalObjectId,
    stores: storesInput,
    store: optionalObjectId,
    Store: z.string().trim().optional(),
    qtyType: qtyType.default("box"),
    damage: z.enum(["Fresh", "Damage", "Both"]).optional().default("Fresh"),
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
    if (dateFrom && dateFrom < STOCK_FLOW_MIN_DATE) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Stock flow report is available from 15 Sep 2026 onward",
        path: ["dateFrom"],
      });
    }
    if (dateTo && dateTo < STOCK_FLOW_MIN_DATE) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Stock flow report is available from 15 Sep 2026 onward",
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
    const stores = Array.isArray(value.stores) ? value.stores : [];
    const fromStoreCsv = String(value.Store || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!stores.length && !value.store && !fromStoreCsv.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Select at least one department",
        path: ["stores"],
      });
    }
  })
  .transform((value) => {
    const fromCsv = String(value.Store || "")
      .split(",")
      .map((s) => s.trim())
      .filter((id) => objectId.safeParse(id).success);
    const stores =
      Array.isArray(value.stores) && value.stores.length
        ? [...new Set(value.stores)]
        : value.store
          ? [value.store]
          : fromCsv;
    const dateFrom = value.dateFrom || value.startDate;
    const dateTo = value.dateTo || value.endDate;
    return {
      dateFrom,
      dateTo,
      startDate: dateFrom,
      endDate: dateTo,
      location: value.location,
      stores,
      store: stores[0],
      qtyType: value.qtyType,
      damage: value.damage || "Fresh",
    };
  });
