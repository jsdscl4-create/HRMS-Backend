import z from "zod";

const objectId = (label) =>
  z
    .string({ message: `${label} is required!` })
    .trim()
    .regex(/^[a-fA-F0-9]{24}$/, `${label} is invalid!`);

const optObjectId = z
  .union([z.string(), z.literal(""), z.null()])
  .optional()
  .transform((value) => {
    const text = String(value ?? "").trim();
    return text || undefined;
  })
  .refine((value) => !value || /^[a-fA-F0-9]{24}$/.test(value), "Id is invalid!");

const optText = z
  .union([z.string(), z.number(), z.boolean(), z.null()])
  .optional()
  .transform((value) =>
    value === undefined || value === null ? undefined : String(value).trim(),
  );

const amount = z.coerce.number().default(0);

const voucherLineSchema = z
  .object({
    Account: objectId("Account"),
    Client: optObjectId,
    Distrbutor: optObjectId,
    EBF: optText,
    Loan: optText,
    Advance: optText,
    store: optObjectId,
    Slip: optText,
    slip: optText,
    Narration: optText,
    Debit: amount,
    Credit: amount,
  })
  .passthrough();

const voucherSchema = z
  .object({
    VoucherDate: z.union([z.string(), z.date()]),
    VoucherType: z.string().trim().min(1),
    VoucherMainAccount: objectId("Main account"),
    ChequeNumber: optText,
    Remarks: optText,
    PaidFor: optText,
    status: z.union([z.boolean(), z.string(), z.number()]).optional(),
    TotalDebit: z.union([z.string(), z.number()]).optional(),
    TotalCredit: z.union([z.string(), z.number()]).optional(),
    VoucharData: z.array(voucherLineSchema).min(1),
  })
  .passthrough();

export const pushVoucherBulkSchema = z.array(voucherSchema).min(1);
