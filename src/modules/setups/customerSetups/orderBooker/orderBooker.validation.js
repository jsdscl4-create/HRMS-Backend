import z from "zod";

// form khali field "" bhejta hai, usay "bheja hi nahi" samjho
const blank = (v) => (v === "" || v === null ? undefined : v);

const objectId = (label) =>
  z
    .string({ message: `${label} is required!` })
    .regex(/^[a-fA-F0-9]{24}$/, `${label} is invalid!`);

const reqStr = (label) =>
  z
    .string({ message: `${label} is required!` })
    .trim()
    .min(1, `${label} is required!`);

const optStr = (label) =>
  z.preprocess(
    blank,
    z.string({ message: `${label} must be text` }).trim().optional(),
  );

const orderBookerShape = {
  OrderBookerName: reqStr("Order booker name"),
  // vendor ki _id. masterCode backend khud banata hai (vendor code + order booker code)
  Vendor: objectId("Vendor"),
  salesFlowRef: reqStr("Sales flow ref"),
  PhoneNumber: optStr("Phone number"),
  Cnic: optStr("Cnic"),
  Address: optStr("Address"),
};

export const createOrderBookerSchema = z.object(orderBookerShape).strict();

// bulk: { entries: [{ OrderBookerName, Vendor, salesFlowRef, ... }, ...] }
export const bulkCreateOrderBookerSchema = z
  .object({
    entries: z
      .array(createOrderBookerSchema, { message: "Entries must be a list" })
      .min(1, "At least 1 entry is required!")
      .max(100, "Maximum 100 entries allowed!"),
  })
  .strict();

// update me jo field bheji wohi badlegi
export const updateOrderBookerSchema = z
  .object(orderBookerShape)
  .partial()
  .extend({ orderBookerId: objectId("Order booker ID") })
  .strict()
  .refine((d) => Object.keys(d).length > 1, {
    message: "At least one field is required",
  });

export const deleteOrderBookerSchema = z.object({
  orderBookerId: objectId("Order booker ID"),
});
