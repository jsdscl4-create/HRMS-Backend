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
  id: z.coerce.number().optional(),
  product: refId("Product is required!", "Invalid product id!"),
  Location: refId("Location is required!", "Invalid location id!"),
  Store: refId("Store is required!", "Invalid store id!"),
  Type: z.string().trim().min(1, "Type is required!").default("Open"),
  opneingQty: z.coerce.number(),
  opneingQtyValueExclGst: z.coerce.number(),
  opneingQtyValueInclGst: z.coerce.number(),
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

/** Drop blank rows (no product). Empty InvoetoryData is allowed. */
const inventoryLines = z.preprocess((value) => {
  const list = Array.isArray(value) ? value : [];
  return list.filter((row) => String(row?.product ?? "").trim());
}, z
  .array(inventoryLineSchema)
  .transform((rows) =>
    rows.map((row, index) => ({ ...row, id: index + 1 })),
  ));

const inventoryBody = {
  ...dateRange,
  InvoetoryData: inventoryLines.default([]),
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
