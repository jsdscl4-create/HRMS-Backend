import { z } from "zod";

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

/** Accept array, csv string, or option objects; drop blanks/invalid. Store filter is optional. */
const storesInput = z.preprocess((value) => {
  let list = [];
  if (Array.isArray(value)) {
    list = value.map(idText);
  } else if (value != null && value !== "") {
    list = String(value)
      .split(",")
      .map((item) => item.trim());
  }
  return [...new Set(list.filter((id) => objectId.safeParse(id).success))];
}, z.array(objectId).default([]));

export const storeLedgerReportSchema = z
  .object({
    dateFrom: z.string().trim().min(1).optional(),
    dateTo: z.string().trim().min(1).optional(),
    startDate: z.string().trim().min(1).optional(),
    endDate: z.string().trim().min(1).optional(),
    stores: storesInput,
    store: optionalObjectId,
    Store: z.string().trim().optional(),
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
    if (dateFrom && dateTo && dateFrom > dateTo) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "dateTo must be on or after dateFrom",
        path: ["dateTo"],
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
      stores,
      store: stores[0],
    };
  });
