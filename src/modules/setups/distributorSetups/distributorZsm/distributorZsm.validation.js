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

const zsmShape = {
  ZsmName: z
    .string({ message: "ZSM name is required!" })
    .trim()
    .min(1, "ZSM name is required!"),
  // zone ki _id
  Zone: objectId("Zone"),
  PhoneNumber: optStr("Phone number"),
  Cnic: optStr("Cnic"),
  Address: optStr("Address"),
  ZsmID: optStr("ZSM ID"),
  // service me bcrypt se hash hoke save hota hai
  ZsmPassword: z.preprocess(
    blank,
    z
      .string({ message: "Password must be text" })
      .min(6, "Password must be at least 6 characters")
      .max(64, "Password is too long")
      .optional(),
  ),
  OtpUpdate: optStr("Otp update"),
};

export const createDistributorZsmSchema = z.object(zsmShape).strict();

// bulk: { entries: [{ ZsmName, Zone, ... }, ...] }
export const bulkCreateDistributorZsmSchema = z
  .object({
    entries: z
      .array(createDistributorZsmSchema, { message: "Entries must be a list" })
      .min(1, "At least 1 entry is required!")
      .max(100, "Maximum 100 entries allowed!"),
  })
  .strict()
  .refine(
    (d) => !hasDuplicates(d.entries.map((e) => e.ZsmID).filter(Boolean)),
    { path: ["entries"], message: "Duplicate ZSM IDs in entries!" },
  );

// update me jo field bheji wohi badlegi
export const updateDistributorZsmSchema = z
  .object(zsmShape)
  .partial()
  .extend({ distributorZsmId: objectId("Distributor ZSM ID") })
  .strict()
  .refine((d) => Object.keys(d).length > 1, {
    message: "At least one field is required",
  });

export const deleteDistributorZsmSchema = z.object({
  distributorZsmId: objectId("Distributor ZSM ID"),
});
