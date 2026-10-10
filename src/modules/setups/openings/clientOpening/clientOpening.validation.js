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

const clientLineSchema = z
  .object({
    Client: refValue("Client is required!", "Invalid client id!"),
    Debit: z.coerce.number(),
    Credit: z.coerce.number(),
    store: storeValue,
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
  ClientData: z
    .array(clientLineSchema, { message: "ClientData is required!" })
    .min(1, "ClientData is required!"),
  Status: z.string().trim().min(1, "Status is required!"),
};

export const createClientOpeningSchema = z
  .object(openingBody)
  .superRefine(dateRangeRule);

export const updateClientOpeningSchema = z
  .object({
    clientOpeningId: objectId("Client opening id is required!"),
    ...openingBody,
  })
  .superRefine(dateRangeRule);

export const deleteClientOpeningSchema = z.object({
  clientOpeningId: objectId("Client opening id is required!"),
});
