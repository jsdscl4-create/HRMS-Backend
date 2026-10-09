import z from "zod";
import { hasDuplicates } from "../../../../utils/index.js";

// form khali field "" bhejta hai, usay "bheja hi nahi" samjho
const blank = (v) => (v === "" || v === null ? undefined : v);

const objectId = (label) =>
  z
    .string({ message: `${label} is required!` })
    .regex(/^[a-fA-F0-9]{24}$/, `${label} is invalid!`);

const transporterShape = {
  TransporterName: z
    .string({ message: "Transporter name is required!" })
    .trim()
    .min(1, "Transporter name is required!"),
  OldCode: z
    .string({ message: "Old code is required!" })
    .trim()
    .min(1, "Old code is required!"),
  Accounts: z.preprocess(
    blank,
    z.string({ message: "Accounts must be text" }).trim().optional(),
  ),
};

export const createTransporterSchema = z.object(transporterShape).strict();

// bulk: { entries: [{ TransporterName, OldCode, Accounts? }, ...] }
export const bulkCreateTransporterSchema = z
  .object({
    entries: z
      .array(createTransporterSchema, { message: "Entries must be a list" })
      .min(1, "At least 1 entry is required!")
      .max(100, "Maximum 100 entries allowed!"),
  })
  .strict()
  .refine((d) => !hasDuplicates(d.entries.map((e) => e.TransporterName)), {
    path: ["entries"],
    message: "Duplicate transporter names in entries!",
  });

// update me jo field bheji wohi badlegi
export const updateTransporterSchema = z
  .object(transporterShape)
  .partial()
  .extend({ transporterId: objectId("Transporter ID") })
  .strict()
  .refine((d) => Object.keys(d).length > 1, {
    message: "At least one field is required",
  });

export const deleteTransporterSchema = z.object({
  transporterId: objectId("Transporter ID"),
});
