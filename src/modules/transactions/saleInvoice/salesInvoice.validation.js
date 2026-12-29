import z from "zod";
import { labels } from "../../../labels/index.js";

const objectId = (label) =>
  z
    .string({ message: `${label} is required!` })
    .trim()
    .regex(/^[a-fA-F0-9]{24}$/, `${label} is invalid!`);

const num = (label) =>
  z.coerce.number({ message: `${label} must be a number` }).default(0);

const optStr = z.string().trim().optional();

const salesLineSchema = z
  .object({
    id: z.coerce.number().optional(),
    product: objectId("Product"),
    totalBox: z.coerce
      .number({ message: "Total box must be a number" })
      .positive("Total box must be greater than 0"),
    unit: num("Unit"),
    box: num("Box"),
    carton: num("Carton"),
    TotalValueExclGst: num("Total value excl gst"),
    Gst: num("Gst"),
    GrossAmntinclGst: num("Gross amount incl gst"),
    AdvanceTax: num("Advance tax"),
    diBspass: num("Di bspass"),
    RToffer: num("RT offer"),
    WToffer: num("WT offer"),
    RpDrive: num("Rp drive"),
    WHOLESALEDEAL: num("Wholesale deal"),
    RTWholeSale: num("RT wholesale"),
    SubDisTPromotion: num("Sub dist promotion"),
    TradeOffer: num("Trade offer"),
    HOTZONEDRIVE: num("Hot zone drive"),
    SPECIALDISCOUNT: num("Special discount"),
    ValueAfterDis: num("Value after discount"),
    netAmunt: num("Net amount"),
  })
  .passthrough();

const salesInvoiceBody = {
  Client: objectId("Client"),
  Store: objectId("Store"),
  Location: objectId("Location"),
  SalesInvoiceDate: z
    .string({ message: "SalesInvoiceDate is required!" })
    .trim()
    .min(1, "SalesInvoiceDate is required!"),
  SalesFlowRef: z
    .string({ message: "SalesFlowRef is required!" })
    .trim()
    .min(1, "SalesFlowRef is required!"),
  OrderBooker: objectId("Order booker"),
  PostStatus: z.union([z.boolean(), z.string().trim()]).optional(),
  SalesData: z
    .array(salesLineSchema, { message: "SalesData is required!" })
    .min(1, "SalesData is required!"),
  TotalAmount: num("Total amount"),
  RecivedAmount: num("Received amount"),
  RemainingAmount: num("Remaining amount"),
  PaymentDetail: z.array(z.any()).optional(),
  TTS: num("TTS"),
  Shortage: num("Shortage"),
  Remarks: optStr,
};

export const createSalesInvoiceSchema = z.object(salesInvoiceBody).strict();

export const bulkCreateSalesInvoiceSchema = z
  .object({
    salesInvoices: z
      .array(
        z
          .object({
            ...salesInvoiceBody,
            OrderBooker: objectId("Order booker"),
          })
          .strict(),
        {
          message: "salesInvoices is required!",
        },
      )
      .min(1, "salesInvoices is required!"),
  })
  .strict();

export const updateSalesInvoiceSchema = z
  .object({
    salesInvoiceId: objectId("Sales invoice id"),
    ...salesInvoiceBody,
  })
  .strict();

const voucherLineSchema = z
  .object({
    Account: objectId("Account"),
    Debit: num("Debit"),
    Credit: num("Credit"),
    store: objectId("Store").optional(),
    Client: optStr,
    ClientRef2: optStr,
  })
  .passthrough();

const postSalesInvoiceBody = {
  salesInvoiceId: objectId("Sales invoice id"),
  // Server rebuilds from Administrative — FE lines ignored / optional.
  VoucharData: z.array(voucherLineSchema).optional(),
  VoucherDate: optStr,
  VoucherType: optStr,
  status: optStr,
  VoucherMainAccount: optStr,
  TotalDebit: optStr,
  TotalCredit: optStr,
  Remarks: optStr,
};

export const postSalesInvoiceSchema = z.object(postSalesInvoiceBody).strict();

export const SALES_INVOICE_BULK_POST_MAX = 50;

export const bulkPostSalesInvoiceSchema = z
  .object({
    salesInvoices: z
      .array(z.object(postSalesInvoiceBody).strict(), {
        message: "salesInvoices is required!",
      })
      .min(1, "salesInvoices is required!")
      .max(
        SALES_INVOICE_BULK_POST_MAX,
        labels.salesInvoiceBulkPostMaxExceeded.replace(
          "{max}",
          String(SALES_INVOICE_BULK_POST_MAX),
        ),
      ),
  })
  .strict();

export const salesInvoiceRangeBoundsSchema = z.object({
  status: z.enum(["draft", "posted"]).default("posted"),
});

export const salesInvoiceRangeIdsSchema = z.object({
  from: z
    .string({ message: labels.salesInvoiceRangeRequired })
    .trim()
    .min(1, labels.salesInvoiceRangeRequired),
  to: z
    .string({ message: labels.salesInvoiceRangeRequired })
    .trim()
    .min(1, labels.salesInvoiceRangeRequired),
  status: z.enum(["draft", "posted"]).default("draft"),
});

export const unpostSalesInvoiceSchema = z
  .object({
    salesInvoiceId: objectId("Sales invoice id"),
  })
  .strict();

export const bulkUnpostSalesInvoiceSchema = z
  .object({
    salesInvoiceIds: z
      .array(objectId("Sales invoice id"), {
        message: "salesInvoiceIds is required!",
      })
      .min(1, "salesInvoiceIds is required!")
      .max(
        SALES_INVOICE_BULK_POST_MAX,
        labels.salesInvoiceBulkUnpostMaxExceeded.replace(
          "{max}",
          String(SALES_INVOICE_BULK_POST_MAX),
        ),
      ),
  })
  .strict();

export const deleteSalesInvoiceSchema = z
  .object({
    salesInvoiceId: objectId("Sales invoice id"),
  })
  .strict();

export const addSalesInvoiceRemarksSchema = z
  .object({
    SalesInvoice: z.string().trim().optional(),
    SalesFlowRef: z.string().trim().optional(),
    Remarks: z
      .string({ message: "Remarks is required!" })
      .trim()
      .min(1, "Remarks is required!"),
  })
  .strict()
  .superRefine((value, ctx) => {
    const invoiceNumber = String(value.SalesInvoice || "").trim();
    const salesFlowRef = String(value.SalesFlowRef || "").trim();
    if (!invoiceNumber && !salesFlowRef) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "SalesInvoice is required!",
        path: ["SalesInvoice"],
      });
    }
  });

export const salesInvoiceByIdsSchema = z
  .object({
    salesInvoiceIds: z
      .array(objectId("Sales invoice id"), {
        message: "salesInvoiceIds is required!",
      })
      .min(1, "salesInvoiceIds is required!"),
  })
  .strict();

export const salesInvoiceOpenByClientsSchema = z
  .object({
    clientIds: z
      .array(objectId("Client id"), {
        message: "clientIds is required!",
      })
      .max(1000, "Too many clients"),
  })
  .strict();

export const salesInvoiceRemainingByRefsSchema = z
  .object({
    refs: z
      .array(
        z.string({ message: "Ref is required!" }).trim().min(1, "Ref is required!"),
        { message: "refs is required!" },
      )
      .max(500, "Too many refs"),
  })
  .strict();
