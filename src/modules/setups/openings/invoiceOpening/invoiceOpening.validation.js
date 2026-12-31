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

const invoiceKey = (value) => String(value ?? "").trim().toLowerCase();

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

const uniqueInvoiceRule = (data, ctx) => {
  dateRangeRule(data, ctx);
  const seen = new Set();
  (data.InvoiceData || []).forEach((row, index) => {
    const key = invoiceKey(row?.Invoice);
    if (!key) return;
    if (seen.has(key)) {
      ctx.addIssue({
        code: "custom",
        path: ["InvoiceData", index, "Invoice"],
        message: "Invoice already exists!",
      });
      return;
    }
    seen.add(key);
  });
};

export const createInvoiceOpeningSchema = z
  .object({
    ...dateRange,
    InvoiceData: z
      .array(invoiceLineSchema, { message: "InvoiceData is required!" })
      .min(1, "InvoiceData is required!"),
  })
  .superRefine(uniqueInvoiceRule);

export const updateInvoiceOpeningSchema = z
  .object({
    invoiceOpeningId: objectId("Invoice opening id is required!"),
    ...dateRange,
    InvoiceData: z
      .array(invoiceLineSchema, { message: "InvoiceData is required!" })
      .min(1, "InvoiceData is required!"),
  })
  .superRefine(uniqueInvoiceRule);

export const deleteInvoiceOpeningSchema = z.object({
  invoiceOpeningId: objectId("Invoice opening id is required!"),
});
