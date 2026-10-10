import z from "zod";

const objectId = (requiredMessage) =>
  z
    .string({ message: requiredMessage })
    .trim()
    .regex(/^[a-fA-F0-9]{24}$/, "Invalid opening inventory id!");

const refId = (requiredMessage, invalidMessage) =>
  z
    .string({ message: requiredMessage })
    .trim()
    .regex(/^[a-fA-F0-9]{24}$/, invalidMessage);

const inventoryLineSchema = z.object({
  id: z.number(),
  product: refId("Product is required!", "Invalid product id!"),
  Location: refId("Location is required!", "Invalid location id!"),
  Store: refId("Store is required!", "Invalid store id!"),
  Type: z.string().trim().min(1, "Type is required!"),
  opneingQty: z.number(),
  opneingQtyValueExclGst: z.number(),
  opneingQtyValueInclGst: z.number(),
});

const dateRange = {
  DateStart: z.string().trim().min(1, "DateStart is required!"),
  DateEnd: z.string().trim().min(1, "DateEnd is required!"),
};

const dateRangeRule = (data, ctx) => {
  const start = new Date(data.DateStart);
  const end = new Date(data.DateEnd);
  if (
    Number.isFinite(start.getTime()) &&
    Number.isFinite(end.getTime()) &&
    end <= start
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["DateEnd"],
      message: "DateEnd must be greater than DateStart!",
    });
  }
};

const inventoryBody = {
  ...dateRange,
  InvoetoryData: z
    .array(inventoryLineSchema, { message: "InvoetoryData is required!" })
    .min(1, "InvoetoryData is required!"),
  Status: z.string().trim().min(1, "Status is required!"),
};

export const createOpeningInventorySchema = z
  .object(inventoryBody)
  .superRefine(dateRangeRule);

export const updateOpeningInventorySchema = z
  .object({
    openingInventoryId: objectId("Opening inventory id is required!"),
    ...inventoryBody,
  })
  .superRefine(dateRangeRule);

export const deleteOpeningInventorySchema = z.object({
  openingInventoryId: objectId("Opening inventory id is required!"),
});

export const deleteOpeningInventoryYearSchema = z
  .object(dateRange)
  .superRefine(dateRangeRule);

export const updateOpeningInventoryStatusSchema = z.object({
  openingInventoryId: objectId("Opening inventory id is required!"),
  Status: z.enum(["Open", "Unpost", "Closed"]),
});
