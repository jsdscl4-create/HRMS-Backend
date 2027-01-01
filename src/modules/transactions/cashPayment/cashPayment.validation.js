import z from "zod";

const objectId = (label) =>
  z
    .string({ message: `${label} is required!` })
    .trim()
    .regex(/^[a-fA-F0-9]{24}$/, `${label} is invalid!`);

const num = (label) =>
  z.coerce.number({ message: `${label} must be a number` }).default(0);

const optStr = z
  .union([z.string(), z.number(), z.boolean()])
  .optional()
  .transform((v) =>
    v === undefined || v === null ? undefined : String(v).trim(),
  );

const optObjectId = (label) =>
  z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || /^[a-fA-F0-9]{24}$/.test(v), `${label} is invalid!`);

const voucherLineSchema = z
  .object({
    id: z.coerce.number().optional(),
    Account: objectId("Account"),
    Debit: num("Debit"),
    Credit: num("Credit"),
    store: z
      .string({ message: "Store is required!" })
      .trim()
      .transform((v) => (v === "0" ? "" : v))
      .refine((v) => !v || /^[a-fA-F0-9]{24}$/.test(v), "Store is invalid!"),
    vendor: optStr,
    Narration: optStr,
    Ref: optStr,
    Slip: optStr,
    show: z.union([z.boolean(), z.string()]).optional(),
    Client: optStr,
    Transporter: optStr,
    ClientRef2: optStr,
  })
  .passthrough();

const cashPaymentBody = {
  VoucherDate: z
    .string({ message: "VoucherDate is required!" })
    .trim()
    .min(1, "VoucherDate is required!"),
  Ref: optStr,
  PaidTo: optStr,
  PaidFor: optStr,
  VoucherMainAccount: optStr,
  Status: z.union([z.boolean(), z.string().trim()]).optional(),
  status: z.union([z.boolean(), z.string().trim()]).optional(),
  VoucherType: optStr,
  VoucherNumber: optStr,
  TotalDebit: z.union([z.string(), z.number()]).optional(),
  TotalCredit: z.union([z.string(), z.number()]).optional(),
  Remarks: optStr,
  VoucharData: z
    .array(voucherLineSchema, { message: "VoucharData is required!" })
    .min(1, "VoucharData is required!"),
};

export const createCashPaymentSchema = z.object(cashPaymentBody).strict();

export const updateCashPaymentSchema = z
  .object({
    cashPaymentId: objectId("Cash payment id"),
    ...cashPaymentBody,
  })
  .strict();

export const deleteCashPaymentSchema = z
  .object({
    cashPaymentId: objectId("Cash payment id"),
  })
  .strict();

export const postCashPaymentSchema = deleteCashPaymentSchema;
export const unpostCashPaymentSchema = deleteCashPaymentSchema;
