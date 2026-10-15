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

export const createPurchaseReturnSchema = z
  .object({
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
  })
  .strict();
