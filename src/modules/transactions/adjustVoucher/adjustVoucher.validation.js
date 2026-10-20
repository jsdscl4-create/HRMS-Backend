import z from "zod";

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
