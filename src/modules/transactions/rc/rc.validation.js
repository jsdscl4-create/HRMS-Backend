import z from "zod";

const objectId = (label) =>
  z
    .string({ message: `${label} is required!` })
    .trim()
    .regex(/^[a-fA-F0-9]{24}$/, `${label} is invalid!`);

const qty = (label) =>
  z.coerce
    .number({ message: `${label} must be a number` })
    .min(0, `${label} cannot be negative`)
    .default(0);

const rcLineSchema = z
  .object({
    productId: objectId("Product"),
    ctn: qty("Ctn"),
    box: qty("Box"),
    totalBox: qty("TotalBox").optional(),
  })
  .strict()
  .superRefine((row, ctx) => {
    if (row.ctn === 0 && row.box === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["ctn"],
        message: "At least one of ctn or box must be greater than 0",
      });
    }
  });

const rcBody = {
  Vendor: objectId("Vendor"),
  Store: objectId("Store"),
  Location: objectId("Location"),
  RcDate: z
    .string({ message: "RcDate is required!" })
    .trim()
    .min(1, "RcDate is required!"),
  SalesFlowRef: z
    .string({ message: "SalesFlowRef is required!" })
    .trim()
    .min(1, "SalesFlowRef is required!"),
  PostStatus: z.union([z.boolean(), z.string().trim()]).optional(),
  RcData: z
    .array(rcLineSchema, { message: "RcData is required!" })
    .min(1, "RcData is required!"),
};

export const createRcSchema = z.object(rcBody).strict();

export const updateRcSchema = z
  .object({
    rcId: objectId("RC id"),
    ...rcBody,
  })
  .strict();

export const unpostRcSchema = z
  .object({
    rcId: objectId("RC id"),
  })
  .strict();

export const postRcSchema = unpostRcSchema;
