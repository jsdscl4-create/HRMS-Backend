// validators/earningDeductionCode.validator.js
import { z } from "zod";

const TYPES = ["earning", "deduction"];

const baseShape = {
  code: z
    .string({ message: "Code is required" })
    .trim()
    .min(1, "Code is required")
    .max(20, "Code is too long")
    .toUpperCase(), // schema me uppercase: true tha

  name: z
    .string({ message: "Name is required" })
    .trim()
    .min(1, "Name is required")
    .max(100, "Name is too long"), // Bonus, Penalty

  type: z.enum(TYPES, { message: "Type must be earning or deduction" }),

  active: z.boolean({ message: "Active must be true or false" }).default(true),
};

// Create
export const createEarningDeductionCodeSchema = z.object(baseShape).strict(); // createdBy jaisi extra fields reject

// Update: sab fields optional, default nahi lagta
export const updateEarningDeductionCodeSchema = z
  .object({
    code: baseShape.code.optional(),
    name: baseShape.name.optional(),
    type: baseShape.type.optional(),
    active: z.boolean({ message: "Active must be true or false" }).optional(),
    earningDeductionCodeId: z
      .string()
      .min(1, "Earning deduction code ID is required"),
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0, {
    message: "At least one field is required",
  });

export const deleteEarningDeductionCodeSchema = z.object({
  earningDeductionCodeId: z
    .string()
    .min(1, "Earning deduction code ID is required"),
});
