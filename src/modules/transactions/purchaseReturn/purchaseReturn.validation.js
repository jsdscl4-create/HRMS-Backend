import z from "zod";

const objectId = (label) =>
  z
    .string({ message: `${label} is required!` })
    .trim()
    .regex(/^[a-fA-F0-9]{24}$/, `${label} is invalid!`);

const num = (label) =>
  z.coerce.number({ message: `${label} must be a number` }).default(0);

const optStr = z.string().trim().optional();

const purchaseReturnLineSchema = z
  .object({
    id: z.coerce.number().optional(),
    product: objectId("Product"),
    box: num("Box"),
    carton: num("Carton"),
    unit: num("Unit"),
    totalBox: num("Total box"),
    Condition: optStr,
    rate: num("Rate"),
    Gst: num("Gst"),
    inclGstAmnt: num("Incl gst amount"),
    netAmunt: num("Net amount"),
    PerBoxValueGrs: num("Per box value gross"),
    perBoxAmount: num("Per box amount"),
    GrossAmount: num("Gross amount"),
    discount: num("Discount"),
    AfterTaxdiscount: num("After tax discount"),
    ValueAfterDiscout: num("Value after discount"),
    ValuewithGst: num("Value with gst"),
    AdvanceTax: num("Advance tax"),
    NetAmountWintAdvanceTax: num("Net amount with advance tax"),
    RetailValue: num("Retail value"),
  })
  .passthrough();

const purchaseReturnBody = {
  Vendor: objectId("Vendor"),
  Store: objectId("Store"),
  Location: objectId("Location"),
  PurchaseReturnDate: z
    .string({ message: "PurchaseReturnDate is required!" })
    .trim()
    .min(1, "PurchaseReturnDate is required!"),
  SalesFlowRef: z
    .string({ message: "SalesFlowRef is required!" })
    .trim()
    .min(1, "SalesFlowRef is required!"),
  PostStatus: z.union([z.boolean(), z.string().trim()]).optional(),
  PurchaseReturnData: z
    .array(purchaseReturnLineSchema, {
      message: "PurchaseReturnData is required!",
    })
    .min(1, "PurchaseReturnData is required!"),
  purchase: objectId("Purchase").optional(),
  VendorCode: optStr,
};

export const createPurchaseReturnSchema = z
  .object(purchaseReturnBody)
  .strict();

export const bulkCreatePurchaseReturnSchema = z
  .object({
    purchaseReturns: z
      .array(z.object(purchaseReturnBody).strict(), {
        message: "purchaseReturns is required!",
      })
      .min(1, "purchaseReturns is required!"),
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

const postPurchaseReturnBody = {
  purchaseReturnId: objectId("Purchase return id"),
  VoucharData: z
    .array(voucherLineSchema, { message: "VoucharData is required!" })
    .min(1, "VoucharData is required!"),
  VoucherDate: optStr,
  VoucherType: optStr,
  status: optStr,
  VoucherMainAccount: optStr,
  TotalDebit: optStr,
  TotalCredit: optStr,
  Remarks: optStr,
};

export const postPurchaseReturnSchema = z
  .object(postPurchaseReturnBody)
  .strict();

export const bulkPostPurchaseReturnSchema = z
  .object({
    purchaseReturns: z
      .array(z.object(postPurchaseReturnBody).strict(), {
        message: "purchaseReturns is required!",
      })
      .min(1, "purchaseReturns is required!"),
  })
  .strict();

export const unpostPurchaseReturnSchema = z
  .object({
    purchaseReturnId: objectId("Purchase return id"),
  })
  .strict();

export const bulkUnpostPurchaseReturnSchema = z
  .object({
    purchaseReturnIds: z
      .array(objectId("Purchase return id"), {
        message: "purchaseReturnIds is required!",
      })
      .min(1, "purchaseReturnIds is required!"),
  })
  .strict();

export const deletePurchaseReturnSchema = z
  .object({
    purchaseReturnId: objectId("Purchase return id"),
  })
  .strict();
