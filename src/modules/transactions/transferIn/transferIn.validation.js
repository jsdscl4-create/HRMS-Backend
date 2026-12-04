import z from "zod";

const objectId = (label) =>
  z
    .string({ message: `${label} is required!` })
    .trim()
    .regex(/^[a-fA-F0-9]{24}$/, `${label} is invalid!`);

const emptyToUndef = (v) =>
  v === null || v === "" || v === undefined ? undefined : v;

const optObjectId = (label) =>
  z.preprocess(
    emptyToUndef,
    z
      .string()
      .trim()
      .regex(/^[a-fA-F0-9]{24}$/, `${label} is invalid!`)
      .optional(),
  );

const num = (label) =>
  z.preprocess(
    (v) => (v === null || v === "" || v === undefined ? 0 : v),
    z.coerce.number({ message: `${label} must be a number` }).default(0),
  );

const optStr = z.string().trim().optional();

const transferLineSchema = z
  .object({
    id: z.coerce.number().optional(),
    product: objectId("Product"),
    box: num("Box"),
    totalBox: z.coerce
      .number({ message: "Total box must be a number" })
      .positive("Total box must be greater than 0"),
    Rate: num("Rate"),
    GrossAmount: num("Gross amount"),
  })
  .passthrough();

const transferInBody = {
  // frontend bhej sakta hai; backend auto generate karta hai
  TransferCode: optStr,
  SalesFlowRef: z
    .string({ message: "SalesFlowRef is required!" })
    .trim()
    .min(1, "SalesFlowRef is required!"),
  TransferInDate: z
    .string({ message: "TransferInDate is required!" })
    .trim()
    .min(1, "TransferInDate is required!"),
  TransferType: z.enum(["External Transfer", "Internal Transfer"], {
    message: "TransferType must be External Transfer or Internal Transfer!",
  }),
  LocationFrom: optObjectId("Location from"),
  StoreFrom: optObjectId("Store from"),
  LocationTo: objectId("Location to"),
  StoreTo: objectId("Store to"),
  Account: optObjectId("Account"),
  // create par hamesha false; galat value (e.g. TransferType) ignore
  PostStatus: z.preprocess((v) => {
    if (v === true || v === false || v === "true" || v === "false") return v;
    return undefined;
  }, z.union([z.boolean(), z.enum(["true", "false"])]).optional()),
  TransferData: z
    .array(transferLineSchema, { message: "TransferData is required!" })
    .min(1, "TransferData is required!"),
};

const transferTypeRules = (data, ctx) => {
  if (data.TransferType === "Internal Transfer") {
    if (!data.LocationFrom) {
      ctx.addIssue({
        code: "custom",
        path: ["LocationFrom"],
        message: "LocationFrom is required for Internal Transfer!",
      });
    }
    if (!data.StoreFrom) {
      ctx.addIssue({
        code: "custom",
        path: ["StoreFrom"],
        message: "StoreFrom is required for Internal Transfer!",
      });
    }
    // Same store allowed when locations differ (stock key is Store+Location).
    if (
      data.StoreFrom &&
      data.StoreTo &&
      data.LocationFrom &&
      data.LocationTo &&
      String(data.StoreFrom) === String(data.StoreTo) &&
      String(data.LocationFrom) === String(data.LocationTo)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["StoreTo"],
        message: "StoreTo and LocationTo must differ from StoreFrom and LocationFrom!",
      });
    }
  }

  if (data.TransferType === "External Transfer") {
    if (data.LocationFrom) {
      ctx.addIssue({
        code: "custom",
        path: ["LocationFrom"],
        message: "LocationFrom must be empty for External Transfer!",
      });
    }
    if (data.StoreFrom) {
      ctx.addIssue({
        code: "custom",
        path: ["StoreFrom"],
        message: "StoreFrom must be empty for External Transfer!",
      });
    }
    if (!data.Account) {
      ctx.addIssue({
        code: "custom",
        path: ["Account"],
        message: "Account is required for External Transfer!",
      });
    }
  }
};

export const createTransferInSchema = z
  .object(transferInBody)
  .strict()
  .superRefine(transferTypeRules);

export const bulkCreateTransferInSchema = z
  .object({
    transferIns: z
      .array(z.object(transferInBody).strict().superRefine(transferTypeRules), {
        message: "transferIns is required!",
      })
      .min(1, "transferIns is required!"),
  })
  .strict();

const voucherLineSchema = z
  .object({
    Account: objectId("Account"),
    Debit: num("Debit"),
    Credit: num("Credit"),
    store: optObjectId("Store"),
    Client: optStr,
    ClientRef2: optStr,
  })
  .passthrough();

export const postTransferInSchema = z
  .object({
    transferInId: objectId("Transfer in id"),
    VoucharData: z
      .array(voucherLineSchema, { message: "VoucharData is required!" })
      .min(1, "VoucharData is required!"),
    VoucherDate: optStr,
    VoucherType: optStr,
    status: optStr,
    VoucherMainAccount: optStr,
    TotalDebit: optStr,
    TotalCredit: optStr,
    Remarks: optStr,
  })
  .strict();

export const receiveTransferInSchema = z
  .object({
    transferInId: objectId("Transfer in id"),
  })
  .strict();

export const updateTransferInSchema = z
  .object({
    transferInId: objectId("Transfer in id"),
    ...transferInBody,
  })
  .strict()
  .superRefine(transferTypeRules);

export const deleteTransferInSchema = z
  .object({
    transferInId: objectId("Transfer in id"),
  })
  .strict();
