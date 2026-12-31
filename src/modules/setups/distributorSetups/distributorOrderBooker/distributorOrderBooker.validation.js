import z from "zod";
import { hasDuplicates } from "../../../../utils/index.js";

// form khali field "" bhejta hai, usay "bheja hi nahi" samjho
const blank = (v) => (v === "" || v === null ? undefined : v);

const objectId = (label) =>
  z
    .string({ message: `${label} is required!` })
    .regex(/^[a-fA-F0-9]{24}$/, `${label} is invalid!`);

const optStr = (label) =>
  z.preprocess(
    blank,
    z.string({ message: `${label} must be text` }).trim().optional(),
  );

const orderBookerShape = {
  OrderBookerName: z
    .string({ message: "Order booker name is required!" })
    .trim()
    .min(1, "Order booker name is required!"),
  Zsm: z.preprocess(blank, objectId("ZSM").optional()),
  PhoneNumber: optStr("Phone number"),
  Cnic: optStr("Cnic"),
  Address: optStr("Address"),
  OrderBookerID: optStr("Order booker ID"),
  // service me bcrypt se hash hoke save hota hai
  OrderBookerPassword: z.preprocess(
    blank,
    z
      .string({ message: "Password must be text" })
      .min(6, "Password must be at least 6 characters")
      .max(64, "Password is too long")
      .optional(),
  ),
  OtpUpdate: optStr("Otp update"),
};

export const createDistributorOrderBookerSchema = z
  .object(orderBookerShape)
  .strict();

// bulk: { entries: [{ OrderBookerName, ... }, ...] }
export const bulkCreateDistributorOrderBookerSchema = z
  .object({
    entries: z
      .array(createDistributorOrderBookerSchema, {
        message: "Entries must be a list",
      })
      .min(1, "At least 1 entry is required!")
      .max(500, "Maximum 500 entries allowed!"),
  })
  .strict()
  .refine(
    (d) =>
      !hasDuplicates(d.entries.map((e) => e.OrderBookerID).filter(Boolean)),
    { path: ["entries"], message: "Duplicate order booker IDs in entries!" },
  );

// update me jo field bheji wohi badlegi
export const updateDistributorOrderBookerSchema = z
  .object(orderBookerShape)
  .partial()
  .extend({
    distributorOrderBookerId: objectId("Distributor order booker ID"),
  })
  .strict()
  .refine((d) => Object.keys(d).length > 1, {
    message: "At least one field is required",
  });

export const deleteDistributorOrderBookerSchema = z.object({
  distributorOrderBookerId: objectId("Distributor order booker ID"),
});
