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
    Client: optObjectId,
    Debit: num("Debit"),
    Credit: num("Credit"),
    Ref: optStr,
    ClientRef2: optStr,
    Narration: optStr,
    Slip: optStr,
    show: z.union([z.boolean(), z.string()]).optional(),
  })
  .passthrough();

const bankReceiptBody = {
  VoucherDate: z.union([z.string(), z.date()]),
  PaidTo: optStr,
  VoucherType: z.literal("BR").optional(),
  VoucherMainAccount: objectId("VoucherMainAccount"),
  VoucharData: z
    .array(voucherLineSchema, { message: "VoucharData is required!" })
    .min(1, "VoucharData is required!"),
  Type: optStr,
  VoucherNumber: optStr,
  // Create always posts; optional so FE may send status: true.
  status: z.union([z.boolean(), z.string()]).optional(),
  TotalDebit: z.union([z.string(), z.number()]).optional(),
  TotalCredit: z.union([z.string(), z.number()]).optional(),
  createdBy: optObjectId,
};

export const createBankReceiptSchema = z.object(bankReceiptBody).strict();

export const updateBankReceiptSchema = z
  .object({
    bankReceiptId: objectId("Bank receipt id"),
    ...bankReceiptBody,
    VoucherMainAccount: objectId("VoucherMainAccount").optional(),
    VoucharData: z
      .array(voucherLineSchema)
      .min(1, "VoucharData is required!")
      .optional(),
    VoucherDate: z.union([z.string(), z.date()]).optional(),
  })
  .strict();

export const postBankReceiptSchema = z
  .object({
    bankReceiptId: objectId("Bank receipt id"),
  })
  .strict();

export const unpostBankReceiptSchema = postBankReceiptSchema;
