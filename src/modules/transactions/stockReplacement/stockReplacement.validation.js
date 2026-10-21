import z from "zod";

const objectId = (label) =>
  z
    .string({ message: `${label} is required!` })
    .trim()
    .regex(/^[a-fA-F0-9]{24}$/, `${label} is invalid!`);

const num = (label) =>
  z.coerce.number({ message: `${label} must be a number` }).default(0);

const optStr = z.string().trim().optional();

const replacementLineSchema = z
  .object({
    id: z.coerce.number().optional(),
    productFrom: objectId("Product from"),
    productTo: objectId("Product to"),
    boxFrom: num("Box from"),
    cartonFrom: num("Carton from"),
    unitFrom: num("Unit from"),
    fromValue: num("From value"),
    totalBoxesFrom: num("Total boxes from"),
    boxTo: num("Box to"),
    cartonTo: num("Carton to"),
    unitTo: num("Unit to"),
    ToValue: num("To value"),
    totalBoxesTo: num("Total boxes to"),
    Reason: optStr,
  })
  .passthrough();

const stockReplacementBody = {
  ReplacementDate: z
    .string({ message: "ReplacementDate is required!" })
    .trim()
    .min(1, "ReplacementDate is required!"),
  StockNo: optStr,
  Customer: objectId("Customer"),
  SalesFlowRef: z
    .string({ message: "SalesFlowRef is required!" })
    .trim()
    .min(1, "SalesFlowRef is required!"),
  Store: objectId("Store"),
  Location: objectId("Location"),
  PostStatus: z.union([z.boolean(), z.string().trim()]).optional(),
  ReplacementData: z
    .array(replacementLineSchema, {
      message: "ReplacementData is required!",
    })
    .min(1, "ReplacementData is required!"),
};

export const createStockReplacementSchema = z
  .object(stockReplacementBody)
  .strict();

export const updateStockReplacementSchema = z
  .object({
    stockReplacementId: objectId("Stock replacement id"),
    ...stockReplacementBody,
  })
  .strict();

export const deleteStockReplacementSchema = z
  .object({
    stockReplacementId: objectId("Stock replacement id"),
  })
  .strict();

export const bulkCreateStockReplacementSchema = z
  .object({
    stockReplacements: z
      .array(z.object(stockReplacementBody).strict(), {
        message: "stockReplacements is required!",
      })
      .min(1, "stockReplacements is required!"),
  })
  .strict();

export const postStockReplacementSchema = z
  .object({
    stockReplacementId: objectId("Stock replacement id"),
  })
  .strict();

export const bulkPostStockReplacementSchema = z
  .object({
    stockReplacementIds: z
      .array(objectId("Stock replacement id"), {
        message: "stockReplacementIds is required!",
      })
      .min(1, "stockReplacementIds is required!"),
  })
  .strict();

export const unpostStockReplacementSchema = z
  .object({
    stockReplacementId: objectId("Stock replacement id"),
  })
  .strict();

export const bulkUnpostStockReplacementSchema = z
  .object({
    stockReplacementIds: z
      .array(objectId("Stock replacement id"), {
        message: "stockReplacementIds is required!",
      })
      .min(1, "stockReplacementIds is required!"),
  })
  .strict();
