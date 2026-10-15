import z from "zod";

const objectId = (label) =>
  z
    .string({ message: `${label} is required!` })
    .trim()
    .regex(/^[a-fA-F0-9]{24}$/, `${label} is invalid!`);

const num = (label) =>
  z.coerce.number({ message: `${label} must be a number` }).default(0);

const purchaseLineSchema = z
  .object({
    id: z.coerce.number().optional(),
    product: objectId("Product"),
    box: num("Box"),
    carton: num("Carton"),
    unit: num("Unit"),
    totalBox: num("Total box"),
    Gst: num("Gst"),
    inclGstAmnt: num("Incl gst amount"),
    netAmunt: num("Net amount"),
    perBoxAmount: num("Per box amount"),
    PerBoxValueGrs: num("Per box value gross"),
    GrossAmount: num("Gross amount"),
    discount: num("Discount"),
    AfterTaxdiscount: num("After tax discount"),
    RetailValue: num("Retail value"),
    ValueAfterDiscout: num("Value after discount"),
    ValuewithGst: num("Value with gst"),
    netAmuntWithAdvnaceTax: num("Net amount with advance tax"),
  })
  .passthrough();

const optStr = z.string().trim().optional();

const purchaseInvoiceBody = {
  Vendor: objectId("Vendor"),
  Store: objectId("Store"),
  Location: objectId("Location"),
  PurchaseInvoiceDate: z
    .string({ message: "PurchaseInvoiceDate is required!" })
    .trim()
    .min(1, "PurchaseInvoiceDate is required!"),
  SalesFlowRef: z
    .string({ message: "SalesFlowRef is required!" })
    .trim()
    .min(1, "SalesFlowRef is required!"),
  PostStatus: z.union([z.boolean(), z.string().trim()]),
  PurchaseData: z
    .array(purchaseLineSchema, { message: "PurchaseData is required!" })
    .min(1, "PurchaseData is required!"),
  TotalAmount: num("Total amount").optional(),
  VoucherRef: optStr,
  AdvanceTax: optStr,
  Discount: optStr,
  Type: z.enum(["RC", "Invoice"], {
    message: "Type must be RC or Invoice!",
  }),
  RCNumber: optStr,
  GST: optStr,
  InvoiceRef: optStr,
};

const requireRcNumber = (data, ctx) => {
  if (data.Type === "RC" && !String(data.RCNumber ?? "").trim()) {
    ctx.addIssue({
      code: "custom",
      path: ["RCNumber"],
      message: "RCNumber is required when Type is RC!",
    });
  }
};

export const createPurchaseInvoiceSchema = z
  .object(purchaseInvoiceBody)
  .strict()
  .superRefine(requireRcNumber);

export const updatePurchaseInvoiceSchema = z
  .object({
    purchaseInvoiceId: objectId("Purchase invoice id"),
    ...purchaseInvoiceBody,
  })
  .strict()
  .superRefine(requireRcNumber);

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

export const postPurchaseInvoiceSchema = z
  .object({
    purchaseInvoiceId: objectId("Purchase invoice id"),
    VoucharData: z
      .array(voucherLineSchema, { message: "VoucharData is required!" })
      .min(1, "VoucharData is required!"),
    VoucherMainAccount: optStr,
    TotalDebit: optStr,
    TotalCredit: optStr,
    Remarks: optStr,
  })
  .strict();

export const unpostPurchaseInvoiceSchema = z
  .object({
    purchaseInvoiceId: objectId("Purchase invoice id"),
  })
  .strict();
