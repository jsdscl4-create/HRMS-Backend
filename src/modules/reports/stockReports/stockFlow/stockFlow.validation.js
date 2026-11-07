import { z } from "zod";

const objectId = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, "Invalid id");

const qtyType = z.enum(["box", "unit", "carton", "three"]);

export const stockFlowReportSchema = z
  .object({
    dateFrom: z.string().trim().min(1),
    dateTo: z.string().trim().min(1),
    location: objectId,
    /** Multi department/store (preferred). */
    stores: z.array(objectId).min(1).optional(),
    /** Legacy single store — still accepted. */
    store: objectId.optional(),
    qtyType: qtyType.default("box"),
  })
  .superRefine((value, ctx) => {
    if (value.dateFrom > value.dateTo) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "dateTo must be on or after dateFrom",
        path: ["dateTo"],
      });
    }
    const stores = Array.isArray(value.stores) ? value.stores : [];
    if (!stores.length && !value.store) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Select at least one department",
        path: ["stores"],
      });
    }
  })
  .transform((value) => {
    const stores =
      Array.isArray(value.stores) && value.stores.length
        ? [...new Set(value.stores)]
        : value.store
          ? [value.store]
          : [];
    return {
      dateFrom: value.dateFrom,
      dateTo: value.dateTo,
      location: value.location,
      stores,
      store: stores[0],
      qtyType: value.qtyType,
    };
  });
