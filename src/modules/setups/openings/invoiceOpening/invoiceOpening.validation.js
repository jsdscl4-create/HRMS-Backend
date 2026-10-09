import z from "zod";

const objectId = (requiredMessage, invalidMessage = "Invalid id!") =>
  z
    .string({ message: requiredMessage })
    .trim()
    .regex(/^[a-fA-F0-9]{24}$/, invalidMessage);

const refValue = (requiredMessage, invalidMessage) =>
  z
    .union([
      objectId(requiredMessage, invalidMessage),
      z
        .object({
          _id: objectId(requiredMessage, invalidMessage),
        })
        .passthrough(),
    ])
    .transform((value) => (typeof value === "string" ? value : value._id));

const invoiceLineSchema = z
  .object({
    id: z
      .union([z.number(), z.string().trim().min(1, "Line id is required!")])
      .optional(),
    Client: z
      .union([
        z.literal(""),
        refValue("Client is required!", "Invalid client id!"),
      ])
      .optional(),
    Invoice: z.union([z.string(), z.number()]).optional(),
    Amount: z.coerce.number(),
    RemaingAmount: z.union([z.string(), z.number()]).optional(),
  })
  .passthrough();

const dateRange = {
  DateStart: z.string().trim().min(1, "DateStart is required!"),
  DateEnd: z.string().trim().min(1, "DateEnd is required!"),
};

export const createInvoiceOpeningSchema = z.object({
  ...dateRange,
  InvoiceData: z.array(invoiceLineSchema),
});

export const updateInvoiceOpeningSchema = z.object({
  invoiceOpeningId: objectId("Invoice opening id is required!"),
  ...dateRange,
  InvoiceData: z.array(invoiceLineSchema),
});

export const deleteInvoiceOpeningSchema = z.object({
  invoiceOpeningId: objectId("Invoice opening id is required!"),
});
