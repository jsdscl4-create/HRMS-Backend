import z from "zod";

const objectId = (requiredMessage, invalidMessage = "Invalid id!") =>
  z
    .string({ message: requiredMessage })
    .trim()
    .regex(/^[a-fA-F0-9]{24}$/, invalidMessage);

const accountRef = z
  .union([
    objectId("Account is required!", "Invalid account id!"),
    z
      .object({
        _id: objectId("Account is required!", "Invalid account id!"),
      })
      .passthrough(),
  ])
  .transform((value) => (typeof value === "string" ? value : value._id));

const accountLineSchema = z
  .object({
    id: z.union([
      z.number(),
      z.string().trim().min(1, "Line id is required!"),
    ]),
    Account: accountRef,
    Debit: z.coerce.number(),
    Credit: z.coerce.number(),
    store: z.string().trim().optional(),
    Store: z.string().trim().optional(),
  })
  .passthrough();

const dateRange = {
  DateStart: z.string().trim().min(1, "DateStart is required!"),
  DateEnd: z.string().trim().min(1, "DateEnd is required!"),
};

export const createAccountOpeningSchema = z.object({
  ...dateRange,
  AccountsData: z.array(accountLineSchema),
  Status: z.string().trim().min(1, "Status is required!"),
});

export const updateAccountOpeningSchema = z.object({
  accountOpeningId: objectId("Account opening id is required!"),
  ...dateRange,
  AccountsData: z.array(accountLineSchema),
  Status: z.string().trim().min(1, "Status is required!").optional(),
});

export const deleteAccountOpeningSchema = z.object({
  accountOpeningId: objectId("Account opening id is required!"),
});

export const saveSundryCreditorAccountOpeningSchema = z.object({
  ...dateRange,
  Account: objectId("Account is required!", "Invalid account id!"),
  StoreBalances: z.array(
    z
      .object({
        store: z.string().trim().optional(),
        Store: z.string().trim().optional(),
        Debit: z.coerce.number().optional(),
        Credit: z.coerce.number().optional(),
      })
      .passthrough(),
  ),
});
