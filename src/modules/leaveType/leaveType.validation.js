// validators/leaveType.validator.js
import { z } from "zod";

const GENDERS = ["all", "male", "female"];

const baseShape = {
  name: z
    .string({ message: "Name is required" })
    .trim()
    .min(1, "Name is required")
    .max(100, "Name is too long"),

  code: z
    .string({ message: "Code is required" })
    .trim()
    .min(1, "Code is required")
    .max(20, "Code is too long")
    .transform((val) => val.toUpperCase()),

  maxDays: z.coerce
    .number({ message: "Max days must be a number" })
    .int("Max days must be a whole number")
    .min(1, "Max days must be at least 1"),

  gender: z
    .enum(GENDERS, { message: "Gender must be all, male or female" })
    .default("all"),

  active: z.boolean({ message: "Active must be true or false" }).default(true),
};

// Create
export const createLeaveTypeSchema = z
  .object(baseShape)
  .strict(); // createdBy jaisi extra fields reject

// Update: sab fields optional, default nahi lagte
export const updateLeaveTypeSchema = z
  .object({
    name: baseShape.name.optional(),
    code: baseShape.code.optional(),
    maxDays: z.coerce
      .number({ message: "Max days must be a number" })
      .int("Max days must be a whole number")
      .min(1, "Max days must be at least 1")
      .optional(),
    gender: z
      .enum(GENDERS, { message: "Gender must be all, male or female" })
      .optional(),
    active: z.boolean({ message: "Active must be true or false" }).optional(),
    leaveTypeId: z.string().min(1, "Leave type ID is required!"),
  })
  .strict()
  .refine(
    ({ leaveTypeId, ...fields }) => Object.keys(fields).length > 0,
    { message: "At least one field is required" }
  );

export const deleteLeaveTypeSchema = z.object({
  leaveTypeId: z.string().min(1, "Leave type ID is required!"),
});