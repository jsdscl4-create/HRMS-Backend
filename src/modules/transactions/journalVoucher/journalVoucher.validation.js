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
  z.coerce
    .number({ message: `${label} must be a number` })
    .min(0, `${label} cannot be negative`)
    .default(0);

const optStr = z.string().trim().optional();

const voucherLineSchema = z
  .object({
    id: z.coerce.number().optional(),
    Account: objectId("Account"),
    store: optObjectId,
    vendor: optObjectId,
    Client: optObjectId,
    Distrbutor: optObjectId,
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

const journalVoucherBody = {
  VoucherDate: z.union([z.string(), z.date()]),
  Cheque: optStr,
  Remarks: optStr,
  Ref: optStr,
  status: z.union([z.boolean(), z.string()]).optional(),
  Status: z.union([z.boolean(), z.string()]).optional(),
  VoucherType: z.literal("JV").optional(),
  VoucherNumber: optStr,
  TotalDebit: z.union([z.string(), z.number()]).optional(),
  TotalCredit: z.union([z.string(), z.number()]).optional(),
  invoiceData: z.array(z.any()).optional(),
  VoucharData: z
    .array(voucherLineSchema, { message: "VoucharData is required!" })
    .min(2, "At least two voucher lines are required!"),
};

export const createJournalVoucherSchema = z.object(journalVoucherBody).strict();

export const updateJournalVoucherSchema = z
  .object({
    journalVoucherId: objectId("Journal voucher id"),
    ...journalVoucherBody,
    VoucherDate: z.union([z.string(), z.date()]).optional(),
    VoucharData: z
      .array(voucherLineSchema)
      .min(2, "At least two voucher lines are required!")
      .optional(),
  })
  .strict();

export const postJournalVoucherSchema = z
  .object({
    journalVoucherId: objectId("Journal voucher id"),
  })
  .strict();

export const unpostJournalVoucherSchema = postJournalVoucherSchema;
