import z from "zod";
import { isValidBankName } from "../../../utils/validateBankName.js";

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
  z.coerce.number({ message: `${label} must be a number` });

const optStr = z.string().trim().optional();

const invoiceSchema = z
  .object({
    invoice: z
      .string({ message: "invoice is required!" })
      .trim()
      .min(1, "invoice is required!"),
    Amount: num("Amount"),
    Type: optStr,
    type: optStr,
  })
  .passthrough()
  .transform((row) => ({
    ...row,
    Type: String(row.Type || row.type || "").trim(),
  }));

const chqItemSchema = z
  .object({
    id: z.coerce.number().optional(),
    Amount: num("Amount"),
    chq: z
      .string({ message: "chq is required!" })
      .trim()
      .min(1, "chq is required!"),
    BankName: z
      .string({ message: "BankName is required!" })
      .trim()
      .min(1, "BankName is required!")
      .refine(isValidBankName, {
        message:
          "BankName cannot be empty, N/A, Null, Empty, or Undefined",
      }),
    staus: optStr,
    Invoice: z
      .string({ message: "Invoice is required!" })
      .trim()
      .min(1, "Invoice is required!"),
    RealizeDate: z
      .string({ message: "RealizeDate is required!" })
      .trim()
      .min(1, "RealizeDate is required!"),
    Type: optStr,
    type: optStr,
  })
  .passthrough()
  .transform((row) => ({
    ...row,
    Type: String(row.Type || row.type || "").trim(),
  }));

const groupedSchema = z
  .object({
    chq: z
      .string({ message: "grouped.chq is required!" })
      .trim()
      .min(1, "grouped.chq is required!"),
    status: optStr,
    items: z.array(chqItemSchema).optional(),
  })
  .passthrough();

const customerChequeBody = {
  Code1: optStr,
  ChqDate: z
    .string({ message: "ChqDate is required!" })
    .trim()
    .min(1, "ChqDate is required!"),
  Customer: objectId("Customer"),
  Store: optObjectId,
  status: optStr,
  invoiceArray: z.array(invoiceSchema).optional(),
  table: z
    .array(chqItemSchema, { message: "table is required!" })
    .min(1, "table is required!"),
  grouped: z.array(groupedSchema).optional(),
};

export const createCustomerChequeSchema = z
  .object(customerChequeBody)
  .strict();

export const bulkCreateCustomerChequeSchema = z
  .object({
    customerCheques: z
      .array(z.object(customerChequeBody).strict(), {
        message: "customerCheques is required!",
      })
      .min(1, "customerCheques is required!"),
  })
  .strict();

const chqStatusEnum = z.enum(
  [
    "Pending",
    "Received",
    "Rejected",
    "Deposit",
    "Return To Customer",
    "Bounce",
    "Bonce",
    "Clear",
  ],
  { message: "status is invalid!" },
);

export const updateCustomerChequeStatusSchema = z
  .object({
    customerChequeId: objectId("Customer cheque id"),
    status: chqStatusEnum,
    chq: optStr,
    RealizeDate: optStr,
    VoucherDate: optStr,
    VoucherMainAccount: optObjectId,
    Account: optObjectId,
    Bank: optObjectId,
  })
  .strict()
  .superRefine((data, ctx) => {
    const status =
      String(data.status || "").toLowerCase() === "bonce"
        ? "Bounce"
        : data.status;
    if (status === "Deposit" && !data.Bank && !data.VoucherMainAccount) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["Bank"],
        message: "Bank is required for Deposit!",
      });
    }
    if (status === "Clear") {
      if (!data.VoucherMainAccount) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["VoucherMainAccount"],
          message: "VoucherMainAccount is required for Clear!",
        });
      }
      if (!data.Account) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["Account"],
          message: "Account is required for Clear!",
        });
      }
    }
  });
