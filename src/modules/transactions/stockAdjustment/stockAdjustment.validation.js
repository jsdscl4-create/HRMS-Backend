import z from "zod";

const objectId = (label) =>
  z
    .string({ message: `${label} is required!` })
    .trim()
    .regex(/^[a-fA-F0-9]{24}$/, `${label} is invalid!`);

const num = (label) =>
  z.coerce.number({ message: `${label} must be a number` }).default(0);

const optStr = z.string().trim().optional();

const adjustmentLineSchema = z
  .object({
    product: objectId("Product").optional(),
    productId: objectId("Product").optional(),
    productName: objectId("Product").optional(),
    lessBox: num("Less box"),
    addBox: num("Add box"),
    lessAmount: num("Less amount"),
    addAmount: num("Add amount"),
  })
  .passthrough()
  .superRefine((row, ctx) => {
    const product = row.product || row.productId || row.productName;
    if (!product) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["product"],
        message: "Product is required!",
      });
    }
    if ((Number(row.addBox) || 0) <= 0 && (Number(row.lessBox) || 0) <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["addBox"],
        message: "Either addBox or lessBox must be greater than 0!",
      });
    }
  })
  .transform((row) => ({
    ...row,
    product: row.product || row.productId || row.productName,
  }));

const stockAdjustmentBody = {
  AdjustmentDate: z
    .string({ message: "AdjustmentDate is required!" })
    .trim()
    .min(1, "AdjustmentDate is required!"),
  SalesFlowRef: optStr,
  Store: objectId("Store"),
  Location: objectId("Location"),
  PostStatus: z.union([z.boolean(), z.string().trim()]).optional(),
  AdjustmentData: z
    .array(adjustmentLineSchema, {
      message: "AdjustmentData is required!",
    })
    .min(1, "AdjustmentData is required!"),
};

export const createStockAdjustmentSchema = z
  .object(stockAdjustmentBody)
  .strict();

export const updateStockAdjustmentSchema = z
  .object({
    stockAdjustmentId: objectId("Stock adjustment id"),
    ...stockAdjustmentBody,
  })
  .strict();

export const deleteStockAdjustmentSchema = z
  .object({
    stockAdjustmentId: objectId("Stock adjustment id"),
  })
  .strict();

export const bulkPostStockAdjustmentSchema = z
  .object({
    stockAdjustmentIds: z
      .array(objectId("Stock adjustment id"), {
        message: "stockAdjustmentIds is required!",
      })
      .min(1, "stockAdjustmentIds is required!"),
  })
  .strict();

export const bulkUnpostStockAdjustmentSchema = z
  .object({
    stockAdjustmentIds: z
      .array(objectId("Stock adjustment id"), {
        message: "stockAdjustmentIds is required!",
      })
      .min(1, "stockAdjustmentIds is required!"),
  })
  .strict();
