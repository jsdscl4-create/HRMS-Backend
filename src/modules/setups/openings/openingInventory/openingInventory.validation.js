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

const inventoryBody = {
  ...dateRange,
  InvoetoryData: z.array(inventoryLineSchema),
  Status: z.string().trim().min(1, "Status is required!"),
};

export const createOpeningInventorySchema = z.object(inventoryBody);

export const updateOpeningInventorySchema = z.object({
  openingInventoryId: objectId("Opening inventory id is required!"),
  ...inventoryBody,
});

export const deleteOpeningInventorySchema = z.object({
  openingInventoryId: objectId("Opening inventory id is required!"),
});

export const deleteOpeningInventoryYearSchema = z.object(dateRange);

export const updateOpeningInventoryStatusSchema = z.object({
  openingInventoryId: objectId("Opening inventory id is required!"),
  Status: z.enum(["Open", "Unpost", "Closed"]),
});
