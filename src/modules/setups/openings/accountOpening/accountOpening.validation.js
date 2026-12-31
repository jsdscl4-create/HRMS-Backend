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
    Location: z.string().trim().optional(),
    location: z.string().trim().optional(),
  })
  .passthrough();

const dateRange = {
  DateStart: z.string().trim().min(1, "DateStart is required!"),
  DateEnd: z.string().trim().min(1, "DateEnd is required!"),
};

const dateRangeRule = (data, ctx) => {
  const start = new Date(data.DateStart);
  const end = new Date(data.DateEnd);
  if (
    Number.isFinite(start.getTime()) &&
    Number.isFinite(end.getTime()) &&
    end <= start
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["DateEnd"],
      message: "DateEnd must be greater than DateStart!",
    });
  }
};

export const createAccountOpeningSchema = z
  .object({
    ...dateRange,
    AccountsData: z
      .array(accountLineSchema, { message: "AccountsData is required!" })
      .min(1, "AccountsData is required!"),
    Status: z.string().trim().min(1, "Status is required!"),
  })
  .superRefine(dateRangeRule);

export const updateAccountOpeningSchema = z
  .object({
    accountOpeningId: objectId("Account opening id is required!"),
    ...dateRange,
    AccountsData: z
      .array(accountLineSchema, { message: "AccountsData is required!" })
      .min(1, "AccountsData is required!"),
    Status: z.string().trim().min(1, "Status is required!").optional(),
  })
  .superRefine(dateRangeRule);

export const deleteAccountOpeningSchema = z.object({
  accountOpeningId: objectId("Account opening id is required!"),
});

export const saveSundryCreditorAccountOpeningSchema = z
  .object({
    ...dateRange,
    Account: objectId("Account is required!", "Invalid account id!"),
    StoreBalances: z
      .array(
        z
          .object({
            store: z.string().trim().optional(),
            Store: z.string().trim().optional(),
            Location: z.string().trim().optional(),
            location: z.string().trim().optional(),
            Debit: z.coerce.number().optional(),
            Credit: z.coerce.number().optional(),
          })
          .passthrough(),
        { message: "StoreBalances is required!" },
      )
      .min(1, "StoreBalances is required!"),
  })
  .superRefine(dateRangeRule);
