import z from "zod";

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

const num = () => z.coerce.number().optional();
const optStr = z.string().trim().optional();

const dcItemSchema = z
  .object({
    id: z.coerce.number().optional(),
    product: objectId("product"),
    box: num(),
    BOX: num(),
    Gst: num(),
    inclGstAmnt: num(),
    netAmunt: num(),
    perBoxAmount: num(),
    PerBoxValueGrs: num(),
    unit: num(),
    carton: num(),
    GrossAmount: num(),
    discount: num(),
    Rate: num(),
    ValueAfterDiscout: num(),
    Remaining: num(),
    RetailValue: num(),
    ValuewithGst: num(),
    netAmuntWithAdvnaceTax: num(),
    totalBox: num(),
    Order: optStr,
    DeliveredBox: num(),
    ReamingBox: num(),
    OriginalRemainingBox: num(),
  })
  .passthrough();

export const createDeliveryChallanSchema = z
  .object({
    DCCode: optStr,
    DCData: z
      .array(dcItemSchema, { message: "DCData is required!" })
      .min(1, "DCData is required!"),
    Distrbutor: objectId("Distrbutor"),
    DCDate: z
      .string({ message: "DCDate is required!" })
      .trim()
      .min(1, "DCDate is required!"),
    PostStatus: z
      .enum(["Pending", "Delivered", "Invoiced", "Cancelled"], {
        message:
          "PostStatus must be Pending, Delivered, Invoiced or Cancelled!",
      })
      .optional(),
    Location: objectId("Location"),
    Store: objectId("Store"),
    Invoice: optStr,
    Transporter: optObjectId,
    BiltyAmount: optStr,
    BiltyNumber: optStr,
    Biltytype: optStr,
    Status: optStr,
  })
  .strict();

export const updateDeliveryChallanBiltySchema = z
  .object({
    deliveryChallanId: objectId("deliveryChallanId"),
    Transporter: objectId("Transporter"),
    BiltyAmount: optStr,
    BiltyNumber: z
      .string({ message: "BiltyNumber is required!" })
      .trim()
      .min(1, "BiltyNumber is required!"),
    Biltytype: optStr,
    Status: optStr,
  })
  .strict();

export const cancelDeliveryChallanSchema = z
  .object({
    deliveryChallanId: objectId("deliveryChallanId"),
  })
  .strict();

export const deleteDeliveryChallanSchema = z
  .object({
    deliveryChallanId: objectId("deliveryChallanId"),
  })
  .strict();
