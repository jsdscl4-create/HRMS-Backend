// validators/allowanceType.validator.js
import { z } from "zod";

const TYPES = ["fixed", "percentage"];

const baseShape = {
  name: z
    .string({ message: "Name is required" })
    .trim()
    .min(1, "Name is required")
    .max(100, "Name is too long"),

  defaultAmount: z.coerce
    .number({ message: "Default amount must be a number" })
    .min(1, "Default amount cannot be negative")
    .default(0),

  type: z
    .enum(TYPES, { message: "Type must be fixed or percentage" })
    .default("fixed"),

  active: z.boolean({ message: "Active must be true or false" }).default(true),
};

// percentage ho to 100 se zyada nahi ho sakta
const percentageRule = (data, ctx) => {
  if (data.type === "percentage" && data.defaultAmount > 100) {
    ctx.addIssue({
      code: "custom",
      path: ["defaultAmount"],
      message: "Percentage cannot be more than 100",
    });
  }
};

// Create
export const createAllowanceTypeSchema = z
  .object(baseShape)
  .strict() // createdBy jaisi extra fields reject
  .superRefine(percentageRule);

// Update: sab fields optional, default nahi lagte
export const updateAllowanceTypeSchema = z
  .object({
    name: baseShape.name.optional(),
    defaultAmount: z.coerce
      .number()
      .min(0, "Default amount cannot be negative")
      .optional(),
    type: z
      .enum(TYPES, { message: "Type must be fixed or percentage" })
      .optional(),
    active: z.boolean().optional(),
    allowanceTypeId: z.string().min(1, "Allowance type ID is required!"),
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0, {
    message: "At least one field is required",
  })
  .superRefine((data, ctx) => {
    if (
      data.type === "percentage" &&
      data.defaultAmount !== undefined &&
      data.defaultAmount > 100
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["defaultAmount"],
        message: "Percentage cannot be more than 100",
      });
    }
  });

export const deleteAllowanceTypeSchema = z.object({
  allowanceTypeId: z.string().min(1, "Allowance type ID is required!"),
});
