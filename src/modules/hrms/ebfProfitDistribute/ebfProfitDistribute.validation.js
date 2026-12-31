import z from "zod";

const monthSchema = z
  .string({ message: "Month is required!" })
  .trim()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Month must be YYYY-MM!");

export const previewEbfProfitSchema = z
  .object({
    month: monthSchema,
  })
  .strict();

export const divideEbfProfitSchema = z
  .object({
    month: monthSchema,
    profitAmount: z.coerce.number({ message: "Profit amount is required!" }),
    save: z.boolean().optional().default(true),
  })
  .strict();

export const createEbfProfitJvSchema = z
  .object({
    month: monthSchema,
  })
  .strict();
