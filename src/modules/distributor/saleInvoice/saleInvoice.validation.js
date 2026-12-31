import z from "zod";

const objectId = (label) =>
  z
    .string({ message: `${label} is required!` })
    .trim()
    .regex(/^[a-fA-F0-9]{24}$/, `${label} is invalid!`);

const optObjectId = z
  .union([z.string(), z.literal("")])
  .optional()
  .transform((v) => (!v || v === "" ? undefined : v))
  .refine((v) => !v || /^[a-fA-F0-9]{24}$/.test(v), "Id is invalid!");

const num = () => z.coerce.number().optional();
const optStr = z.string().trim().optional();

const invoiceItemSchema = z
  .object({
    id: z.coerce.number().optional(),
    product: objectId("product"),
    Store: optObjectId,
    Order: optStr,
    box: num(),
    BOX: num(),
    totalBox: num(),
    DeliveredBox: num(),
    ReamingBox: num(),
    OriginalRemainingBox: num(),
    unit: num(),
    carton: num(),
    Remaining: num(),
    Rate: num(),
    Amount: num(),
    perBoxAmount: num(),
    PerBoxValueGrs: num(),
    GrossAmount: num(),
    discount: num(),
    ValueAfterDiscout: num(),
    RetailValue: num(),
    Gst: num(),
    inclGstAmnt: num(),
    ValuewithGst: num(),
    netAmunt: num(),
    netAmuntWithAdvnaceTax: num(),
    SpecialTO: num(),
    specialdiscount: num(),
    ClaimableSpecialTO: num(),
    UnClaimableSpecialTO: num(),
    netAmount: num(),
  })
  .passthrough();

const voucherLineSchema = z
  .object({
    id: z.coerce.number().optional(),
    Account: objectId("Account"),
    store: optObjectId,
    Client: optObjectId,
    Debit: num(),
    Credit: num(),
    Narration: optStr,
    Ref: optStr,
    ClientRef2: optStr,
  })
  .passthrough();

export const createDistributorSaleInvoiceSchema = z
  .object({
    DitributorInvoiceCode: optStr,
    InvoiceData: z
      .array(invoiceItemSchema, { message: "InvoiceData is required!" })
      .min(1, "InvoiceData is required!"),
    Distrbutor: objectId("Distrbutor"),
    Store: objectId("Store"),
    InvoiceDate: z
      .string({ message: "InvoiceDate is required!" })
      .trim()
      .min(1, "InvoiceDate is required!"),
    DcNumber: z
      .string({ message: "DcNumber is required!" })
      .trim()
      .min(1, "DcNumber is required!"),
    Advance: num(),
    AdvancePay: optStr,
    Remaining: num(),
    RecivedAmount: num(),
    TotalAmount: num(),
    AddAmount: optStr,
    LessAmount: optStr,
    LessAdvanceDis: optStr,
    PerDiscount: optStr,
    Biltytype: optStr,
    BiltyAmount: optStr,
    BiltyNumber: optStr,
    // DSL voucher server-side banega (admin accounts) — FE optional
    VoucherMainAccount: optObjectId,
    VoucharData: z.array(voucherLineSchema).optional(),
    TotalDebit: num(),
    TotalCredit: num(),
    Remarks: optStr,
  })
  .strict();

export const distributorSaleInvoiceByDistributorsSchema = z
  .object({
    distributorIds: z
      .array(objectId("Distributor id"), {
        message: "distributorIds is required!",
      })
      .max(1000, "Too many distributors"),
  })
  .strict();

export const deleteDistributorSaleInvoiceSchema = z
  .object({
    distributorSaleInvoiceId: objectId("Distributor sale invoice id"),
  })
  .strict();
