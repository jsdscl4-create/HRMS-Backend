import z from "zod";

const objectId = (requiredMessage, invalidMessage = "Invalid id!") =>
  z
    .string({ message: requiredMessage })
    .trim()
    .regex(/^[a-fA-F0-9]{24}$/, invalidMessage);

const refValue = (requiredMessage, invalidMessage) =>
  z
    .union([
      objectId(requiredMessage, invalidMessage),
      z
        .object({
          _id: objectId(requiredMessage, invalidMessage),
        })
        .passthrough(),
    ])
    .transform((value) => (typeof value === "string" ? value : value._id));

const storeValue = z
  .union([
    z.literal("0"),
    objectId("Store is required!", "Invalid store id!"),
    z
      .object({
        _id: objectId("Store is required!", "Invalid store id!"),
      })
      .passthrough(),
  ])
  .transform((value) => (typeof value === "string" ? value : value._id));

const vendorLineSchema = z
  .object({
    id: z
      .union([z.number(), z.string().trim().min(1, "Line id is required!")])
      .optional(),
    Vendor: z.preprocess(
      (value) =>
        typeof value === "string"
          ? value.replace(/^Vendor\s*:\s*/i, "").trim()
          : value,
      refValue("Vendor is required!", "Invalid vendor id!"),
    ),
    Store: storeValue.optional(),
    store: storeValue.optional(),
    Debit: z.coerce.number(),
    Credit: z.coerce.number(),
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

const openingBody = {
  ...dateRange,
  VendorData: z
    .array(vendorLineSchema, { message: "VendorData is required!" })
    .min(1, "VendorData is required!"),
  Status: z.string().trim().min(1, "Status is required!"),
};

export const createVendorOpeningSchema = z
  .object(openingBody)
  .superRefine(dateRangeRule);

export const updateVendorOpeningSchema = z
  .object({
    vendorOpeningId: objectId("Vendor opening id is required!"),
    ...openingBody,
  })
  .superRefine(dateRangeRule);

export const deleteVendorOpeningSchema = z.object({
  vendorOpeningId: objectId("Vendor opening id is required!"),
});
