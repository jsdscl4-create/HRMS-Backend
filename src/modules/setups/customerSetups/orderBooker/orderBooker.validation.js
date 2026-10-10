import z from "zod";
import { hasDuplicates } from "../../../../utils/index.js";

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

// client inhein bhej bhi de to ignore: server khud generate karta hai
const ignoredCode = z.any().optional();

const orderBookerShape = {
  OrderBookerName: reqStr("Order booker name"),
  Vendor: objectId("Vendor"),
  salesFlowRef: reqStr("Sales flow ref"),
  Status: optStr("Status"),
  PhoneNumber: optStr("Phone number"),
  Cnic: optStr("Cnic"),
  Address: optStr("Address"),
};

const dropGeneratedCodes = ({
  VendorCode,
  OrderBookerCode,
  MasterCode,
  code,
  masterCode,
  ...rest
}) => rest;

export const createOrderBookerSchema = z
  .object({
    ...orderBookerShape,
    VendorCode: ignoredCode,
    OrderBookerCode: ignoredCode,
    MasterCode: ignoredCode,
    code: ignoredCode,
    masterCode: ignoredCode,
  })
  .strict()
  .transform(dropGeneratedCodes);

// bulk: { entries: [{ OrderBookerName, Vendor, salesFlowRef, ... }, ...] }
export const bulkCreateOrderBookerSchema = z
  .object({
    entries: z
      .array(createOrderBookerSchema, { message: "Entries must be a list" })
      .min(1, "At least 1 entry is required!")
      .max(100, "Maximum 100 entries allowed!"),
  })
  .strict()
  .refine(
    (d) =>
      !hasDuplicates(
        d.entries.map((e) => `${e.Vendor}:${e.OrderBookerName.toLowerCase()}`),
      ),
    {
      path: ["entries"],
      message: "Duplicate order booker names for the same vendor in entries!",
    },
  );

const dropLockedFields = ({
  Vendor,
  VendorCode,
  OrderBookerCode,
  MasterCode,
  code,
  masterCode,
  ...rest
}) => rest;

export const updateOrderBookerSchema = z
  .object({
    ...orderBookerShape,
    Vendor: objectId("Vendor").optional(),
    VendorCode: ignoredCode,
    OrderBookerCode: ignoredCode,
    MasterCode: ignoredCode,
    code: ignoredCode,
    masterCode: ignoredCode,
  })
  .partial()
  .extend({ orderBookerId: objectId("Order booker ID") })
  .strict()
  .transform(dropLockedFields)
  .refine((d) => Object.keys(d).length > 1, {
    message: "At least one field is required",
  });

export const deleteOrderBookerSchema = z.object({
  orderBookerId: objectId("Order booker ID"),
});
