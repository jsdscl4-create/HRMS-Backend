// validators/deductionType.validator.js
import { z } from "zod";

const TYPES = ["fixed", "variable"];

// select / form values arrive as "true" / "false" strings
const boolish = (label) =>
  z.preprocess(
    (value) => {
      if (value === "true") return true;
      if (value === "false") return false;
      return value;
    },
    z.boolean({ message: `${label} must be true or false` }),
  );

const baseShape = {
  name: z
    .string({ message: "Name is required" })
    .trim()
    .min(1, "Name is required")
    .max(100, "Name is too long"), // Provident Fund

  defaultAmount: z.coerce
    .number({ message: "Default amount must be a number" })
    .min(0, "Default amount cannot be negative"),

  type: z.enum(TYPES, { message: "Type must be fixed or variable" }),

  description: z.string().trim().max(500, "Description is too long"),

  mandatory: boolish("Mandatory"),

  taxApplicable: boolish("Tax applicable"),

  active: boolish("Active"),
};

// Create: code is server generated; only name is required
export const createDeductionTypeSchema = z
  .object({
    name: baseShape.name,
    defaultAmount: baseShape.defaultAmount.default(0),
    type: baseShape.type.default("fixed"),
    description: baseShape.description.optional(),
    mandatory: baseShape.mandatory.optional(),
    taxApplicable: baseShape.taxApplicable.optional(),
    active: baseShape.active.default(true),
  })
  .strict(); // createdBy / code jaisi extra fields reject

// Update: sab fields optional, default nahi lagte
export const updateDeductionTypeSchema = z
  .object({
    name: baseShape.name.optional(),
    defaultAmount: baseShape.defaultAmount.optional(),
    type: baseShape.type.optional(),
    description: baseShape.description.optional(),
    mandatory: baseShape.mandatory.optional(),
    taxApplicable: baseShape.taxApplicable.optional(),
    active: baseShape.active.optional(),
    deductionTypeId: z.string().min(1, "Deduction type ID is required!"),
  })
  .strict()
  .refine((d) => Object.keys(d).length > 1, {
    message: "At least one field is required",
  });

export const deleteDeductionTypeSchema = z.object({
  deductionTypeId: z.string().min(1, "Deduction type ID is required!"),
});
