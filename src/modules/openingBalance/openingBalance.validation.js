// validators/openingBalance.validator.js
import { z } from "zod";

const TYPES = ["EBF", "LOAN", "BAD_DEBT"];
const MIN_YEAR = 2000;

const objectId = (label) =>
  z
    .string({ message: `${label} is required` })
    .regex(/^[a-fA-F0-9]{24}$/, `${label} is invalid`);

const year = (label) =>
  z.coerce
    .number({ message: `${label} must be a number` })
    .int(`${label} must be a whole number`)
    .min(MIN_YEAR, `${label} cannot be before ${MIN_YEAR}`)
    .refine(
      (y) => y <= new Date().getFullYear() + 1,
      `${label} is too far in the future`,
    );

const amount = z.coerce
  .number({ message: "Amount must be a number" })
  .min(0, "Amount cannot be negative");

// Create
export const createOpeningBalanceSchema = z
  .object({
    employeeId: objectId("Employee"),
    type: z.enum(TYPES, { message: "Type must be EBF, LOAN or BAD_DEBT" }),
    yearFrom: year("Year from"),
    yearTo: year("Year to"),
    amount,
  })
  .strict(); // createdBy jaisi extra fields reject
