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

const num = (label) =>
  z.coerce.number({ message: `${label} must be a number` }).default(0);

const optStr = z.string().trim().optional();

const voucherLineSchema = z
  .object({
    id: z.coerce.number().optional(),
    Account: objectId("Account"),
    store: optObjectId,
    vendor: optObjectId,
    Client: optObjectId,
    Transporter: optObjectId,
    Debit: num("Debit"),
    Credit: num("Credit"),
    Narration: optStr,
    ClientRef2: optStr,
    Ref: optStr,
    Slip: optStr,
    show: z.union([z.boolean(), z.string()]).optional(),
  })
  .passthrough();

const cashReceiptBody = {
  VoucherDate: z.union([z.string(), z.date()]),
  Cheque: optStr,
  Remarks: optStr,
  PaidFor: optStr,
  Type: optStr,
  VoucherMainAccount: objectId("VoucherMainAccount"),
  status: z.union([z.boolean(), z.string()]).optional(),
  VoucherType: z.literal("CR").optional(),
  VoucherNumber: optStr,
  TotalDebit: z.union([z.string(), z.number()]).optional(),
  TotalCredit: z.union([z.string(), z.number()]).optional(),
  invoiceData: z.array(z.any()).optional(),
  /** Only Sale Invoice Payment Realization may write invoice PaymentDetail. */
  fromSaleInvoiceRealization: z.boolean().optional(),
  VoucharData: z
    .array(voucherLineSchema, { message: "VoucharData is required!" })
    .min(1, "VoucharData is required!"),
};

export const createCashReceiptSchema = z.object(cashReceiptBody).strict();

export const updateCashReceiptSchema = z
  .object({
    cashReceiptId: objectId("Cash receipt id"),
    ...cashReceiptBody,
    VoucherMainAccount: objectId("VoucherMainAccount").optional(),
    VoucharData: z
      .array(voucherLineSchema)
      .min(1, "VoucharData is required!")
      .optional(),
    VoucherDate: z.union([z.string(), z.date()]).optional(),
  })
  .strict();

export const deleteCashReceiptSchema = z
  .object({
    cashReceiptId: objectId("Cash receipt id"),
  })
  .strict();

export const postCashReceiptSchema = deleteCashReceiptSchema;
export const unpostCashReceiptSchema = deleteCashReceiptSchema;
