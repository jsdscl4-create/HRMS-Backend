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

const reciptLineSchema = z
  .object({
    id: z.coerce.number().optional(),
    Account: optObjectId,
    store: optObjectId,
    Client: optObjectId,
    Debit: num("Debit"),
    Credit: num("Credit"),
    Ref: optStr,
    ClientRef2: optStr,
    show: z.union([z.boolean(), z.string()]).optional(),
    Narration: optStr,
  })
  .passthrough();

export const createPaymentReceivedSchema = z
  .object({
    Ref: optStr,
    ReciptNumber: optStr,
    ReciptDate: z
      .string({ message: "ReciptDate is required!" })
      .trim()
      .min(1, "ReciptDate is required!"),
    PaidTo: optStr,
    ReciptMainAccount: objectId("ReciptMainAccount"),
    ReciptData: z
      .array(reciptLineSchema, { message: "ReciptData is required!" })
      .min(1, "ReciptData is required!"),
    Type: optStr,
    forDis: z.enum(["Yes", "No"]).optional(),
    status: optStr,
    TotalDebit: z.union([z.string(), z.number()]).optional(),
    TotalCredit: z.union([z.string(), z.number()]).optional(),
  })
  .strict();

export const postPaymentReceivedVoucherSchema = z
  .object({
    paymentReceivedId: objectId("Payment received id"),
    status: z.enum(["Accepted", "Rejected"], {
      message: "status must be Accepted or Rejected!",
    }),
    RejectReson: optStr,
    Narration: optStr,
  })
  .strict();

export const unpostPaymentReceivedVoucherSchema = z
  .object({
    paymentReceivedId: objectId("Payment received id"),
  })
  .strict();

export const updatePaymentReceivedSchema = createPaymentReceivedSchema
  .extend({
    paymentReceivedId: objectId("Payment received id"),
  })
  .strict();

export const deletePaymentReceivedSchema = z
  .object({
    paymentReceivedId: objectId("Payment received id"),
  })
  .strict();
