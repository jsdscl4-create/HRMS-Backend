import z from "zod";

const accountId = (requiredMessage) =>
  z
    .string({ message: requiredMessage })
    .trim()
    .regex(/^[a-fA-F0-9]{24}$/, "Invalid account id!");

const headerShape = {
  Bank: accountId("Bank is required!"),
  Prefix: z.string().trim().optional(),
  CheuquesStart: z.string().trim().min(1, "Cheque start is required!"),
  CheuquesEnd: z.string().trim().min(1, "Cheque end is required!"),
  Status: z.string().trim().optional(),
};

const chequeRange = (data, ctx) => {
  const start = Number(data.CheuquesStart);
  const end = Number(data.CheuquesEnd);
  if (Number.isFinite(start) && Number.isFinite(end) && end < start) {
    ctx.addIssue({
      code: "custom",
      path: ["CheuquesEnd"],
      message: "Cheque end cannot be before start!",
    });
  }
};

export const createChqBookSchema = z
  .object(headerShape)
  .superRefine(chequeRange);

export const updateChqBookSchema = z
  .object({
    chqBookId: accountId("Cheque book id is required!"),
    ...headerShape,
  })
  .superRefine(chequeRange);

export const deleteChqBookSchema = z.object({
  chqBookId: accountId("Cheque book id is required!"),
});

export const addChqBookChequesSchema = z.object({
  chqBookId: accountId("Cheque book id is required!"),
  Status: z.string().trim().min(1, "Status is required!"),
  Cheuques: z
    .array(
      z
        .object({
          chq: z.union([
            z.string().trim().min(1, "Cheque number is required!"),
            z.number(),
          ]),
          status: z.string().trim().optional(),
        })
        .passthrough(),
    )
    .min(1, "Cheques are required!"),
});

export const updateChqBookChequeStatusSchema = z.object({
  chqBookId: accountId("Cheque book id is required!"),
  Status: z.string().trim().min(1, "Status is required!"),
  chqNumber: z
    .array(
      z.union([
        z.string().trim().min(1, "Cheque number is required!"),
        z.number(),
      ]),
    )
    .min(1, "Cheque number is required!"),
});

export const lastChqBookSchema = z.object({
  Bank: accountId("Bank is required!"),
});
