import z from "zod";

const objectId = (label) =>
  z
    .string({ message: `${label} is required!` })
    .trim()
    .regex(/^[a-fA-F0-9]{24}$/, `${label} is invalid!`);

const num = (label) =>
  z.coerce.number({ message: `${label} must be a number` }).optional();

const optStr = z.string().trim().optional();

const orderItemSchema = z
  .object({
    id: z.coerce.number().optional(),
    product: objectId("product"),
    box: num("box"),
    BOX: num("BOX"),
    Gst: num("Gst"),
    inclGstAmnt: num("inclGstAmnt"),
    netAmunt: num("netAmunt"),
    perBoxAmount: num("perBoxAmount"),
    PerBoxValueGrs: num("PerBoxValueGrs"),
    unit: num("unit"),
    carton: num("carton"),
    GrossAmount: num("GrossAmount"),
    discount: num("discount"),
    Rate: num("Rate"),
    ValueAfterDiscout: num("ValueAfterDiscout"),
    Remaining: num("Remaining"),
    RetailValue: num("RetailValue"),
    ValuewithGst: num("ValuewithGst"),
    netAmuntWithAdvnaceTax: num("netAmuntWithAdvnaceTax"),
    totalBox: num("totalBox"),
  })
  .passthrough();

export const createSaleOrderSchema = z
  .object({
    OrderCode: optStr,
    OrderData: z
      .array(orderItemSchema, { message: "OrderData is required!" })
      .min(1, "OrderData is required!"),
    latitude: optStr,
    longitude: optStr,
    Distrbutor: objectId("Distrbutor"),
    OrderDate: z
      .string({ message: "OrderDate is required!" })
      .trim()
      .min(1, "OrderDate is required!"),
    PostStatus: z
      .enum(
        [
          "Accepted",
          "Process",
          "Partial Delivered",
          "Partially Delivered",
          "Cancelled",
          "Delivered",
          "Off",
        ],
        {
          message:
            "PostStatus must be Accepted, Process, Partial Delivered, Cancelled, Delivered or Off!",
        },
      )
      .optional(),
    TotalAmount: z.coerce.number().optional(),
    Remarks: optStr,
    CleareDetail: optStr,
    FromSNd: optStr,
    type: optStr,
  })
  .strict();

export const updateSaleOrderStatusSchema = z
  .object({
    saleOrderId: objectId("saleOrderId"),
    PostStatus: z.enum(
      [
        "Accepted",
        "Process",
        "Partial Delivered",
        "Partially Delivered",
        "Cancelled",
        "Delivered",
        "Off",
      ],
      {
        message:
          "PostStatus must be Accepted, Process, Partial Delivered, Cancelled, Delivered or Off!",
      },
    ),
  })
  .strict();

export const deleteSaleOrderSchema = z
  .object({
    saleOrderId: objectId("saleOrderId"),
  })
  .strict();

export const saleOrderCreditCheckSchema = z
  .object({
    Distrbutor: objectId("Distrbutor"),
    OrderDate: optStr,
    TotalAmount: z.coerce.number().optional(),
  })
  .strict();
