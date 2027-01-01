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
  /** Only Sale Invoice Payment Realization may write invoice PaymentDetail. */
  fromSaleInvoiceRealization: z.boolean().optional(),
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
    "Reject",
    "Deposit",
    "Return To Customer",
    "ReturntoCustomer",
    "Return to customer",
    "Bounce",
    "Bonce",
    "Clear",
    "Realize",
  ],
  { message: "status is invalid!" },
);

export const customerChequeIdSchema = z.object({
  customerChequeId: objectId("Customer cheque id"),
});

export const updateCustomerChequeDateSchema = z
  .object({
    customerChequeId: objectId("Customer cheque id").optional(),
    id: objectId("Customer cheque id").optional(),
    ChqDate: z.string().trim().min(1, "ChqDate is required!"),
  })
  .passthrough();

export const updateCustomerChequeSchema = z
  .object({
    ...customerChequeBody,
    customerChequeId: objectId("Customer cheque id").optional(),
    id: objectId("Customer cheque id").optional(),
  })
  .passthrough();

export const updateCustomerChequeStatusSchema = z
  .object({
    customerChequeId: objectId("Customer cheque id").optional(),
    id: objectId("Customer cheque id").optional(),
    status: chqStatusEnum,
    chq: optStr,
    RealizeDate: optStr,
    RecOrRejectDate: optStr,
    DepositOrReturn: optStr,
    Date: optStr,
    VoucherDate: optStr,
    VoucherMainAccount: optObjectId,
    Account: optObjectId,
    Bank: optObjectId,
    chqItems: z.array(z.any()).optional(),
  })
  .passthrough()
  .superRefine((data, ctx) => {
    if (!data.customerChequeId && !data.id) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["customerChequeId"],
        message: "Customer cheque id is required!",
      });
    }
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
    const actionDate =
      status === "Received"
        ? data.RecOrRejectDate || data.Date
        : status === "Deposit"
          ? data.DepositOrReturn || data.Date
          : status === "Clear"
            ? data.VoucherDate || data.RealizeDate || data.Date
            : "";
    if (status === "Received" || status === "Deposit" || status === "Clear") {
      const date = String(actionDate || "").trim();
      if (!date) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["Date"],
          message: "Date is required!",
        });
      } else if (!/^\d{4}-\d{2}-\d{2}/.test(date)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["Date"],
          message: "Date is invalid!",
        });
      }
    }
  });
