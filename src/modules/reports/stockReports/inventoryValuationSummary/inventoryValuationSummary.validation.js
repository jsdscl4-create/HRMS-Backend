import { z } from "zod";

const objectIdLike = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, "Invalid store id");

export const inventoryValuationSummarySchema = z
  .object({
    asOfDate: z
      .string({ required_error: "asOfDate is required" })
      .trim()
      .min(1, "asOfDate is required")
      .regex(/^\d{4}-\d{2}-\d{2}$/, "asOfDate must be YYYY-MM-DD"),
    storeId: z.union([objectIdLike, z.literal(""), z.null()]).optional(),
    store: z.union([objectIdLike, z.literal(""), z.null()]).optional(),
    Store: z.union([objectIdLike, z.literal(""), z.null()]).optional(),
    status: z.enum(["Post", "UnPost", "Both"]).optional().default("Post"),
    damage: z.enum(["Fresh", "Damage", "Both"]).optional().default("Fresh"),
  })
  .transform((data) => ({
    asOfDate: data.asOfDate,
    storeId: String(data.storeId || data.store || data.Store || "").trim(),
    status: data.status || "Post",
    damage: data.damage || "Fresh",
  }));

export const inventoryValuationUpdateRatesSchema = z.object({
  storeId: z.union([objectIdLike, z.literal(""), z.null()]).optional(),
  items: z
    .array(
      z.object({
        productId: z.string().trim().min(1),
        storeId: z.string().trim().optional(),
        avgCost: z.coerce.number(),
        balanceQty: z.coerce.number().optional(),
        balanceCost: z.coerce.number().optional(),
      }),
    )
    .min(1),
});
