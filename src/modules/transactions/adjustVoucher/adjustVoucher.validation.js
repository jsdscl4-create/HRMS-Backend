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

export const adjustVoucherSchema = z
  .object({
    voucherNumber: z
      .string({ message: "voucherNumber is required!" })
      .trim()
      .min(1, "voucherNumber is required!"),
    entryId: z.coerce.number({ message: "entryId is required!" }),
    invoice: z
      .string({ message: "invoice is required!" })
      .trim()
      .min(1, "invoice is required!"),
    invoiceAmount: z.coerce
      .number({ message: "invoiceAmount must be a number" })
      .positive("invoiceAmount must be greater than 0"),
    remarks: optStr,
  })
  .strict();

const voucherLineSchema = z
  .object({
    id: z.coerce.number().optional(),
    Account: objectId("Account"),
    store: optObjectId,
    vendor: optObjectId,
    Client: optObjectId,
    Debit: num("Debit"),
    Credit: num("Credit"),
    Narration: optStr,
    ClientRef2: optStr,
    Ref: optStr,
    Slip: optStr,
    show: z.union([z.boolean(), z.string()]).optional(),
  })
  .passthrough();

const invoiceAdjustRowSchema = z
  .object({
    amount: z.coerce.number().optional(),
    inv: optStr,
    store: optStr,
    Ref: optStr,
    Invoice: optStr,
  })
  .passthrough();

export const invoiceAdjustJvSchema = z
  .object({
    VoucherType: z.literal("JV").optional(),
    VoucherNumber: optStr,
    VoucherDate: z.union([z.string(), z.date()], {
      message: "VoucherDate is required!",
    }),
    Remarks: optStr,
    Ref: optStr,
    Cheque: optStr,
    status: z.union([z.boolean(), z.string()]).optional(),
    TotalDebit: z.union([z.string(), z.number()]).optional(),
    TotalCredit: z.union([z.string(), z.number()]).optional(),
    invoiceData: z
      .array(invoiceAdjustRowSchema, {
        message: "invoiceData is required!",
      })
      .min(1, "invoiceData is required!"),
    VoucharData: z
      .array(voucherLineSchema, { message: "VoucharData is required!" })
      .min(2, "At least two voucher lines are required!"),
  })
  .strict();
