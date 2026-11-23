import { z } from "zod";
import {
  bookerAttendanceDefaultLimit,
  bookerAttendanceMaxLimit,
  bookerAttendanceStatusValues,
} from "../../../../constants/BookerAttendance.constants.js";

const day = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

const optionalText = z.preprocess((value) => {
  if (value == null) return "";
  return String(value).trim();
}, z.string().max(120).default(""));

const bookerIds = z.preprocess((value) => {
  if (value == null || value === "") return [];
  if (Array.isArray(value)) return value.map((v) => String(v).trim()).filter(Boolean);
  return String(value)
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
}, z.array(z.string().max(40)).max(500).default([]));

const ordered = (value, ctx) => {
  if (value.startDate > value.endDate) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "endDate must be on or after startDate",
      path: ["endDate"],
    });
  }
};

const filters = {
  startDate: day,
  endDate: day,
  bookerIds,
  status: z
    .enum(bookerAttendanceStatusValues)
    .default("All"),
  search: optionalText,
  printedBy: optionalText,
};

export const bookerAttendanceQuerySchema = z
  .object({
    ...filters,
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(bookerAttendanceMaxLimit)
      .default(bookerAttendanceDefaultLimit),
  })
  .superRefine(ordered);

export const bookerAttendanceExportSchema = z
  .object({
    ...filters,
    format: z.enum(["xlsx", "csv", "json"]).default("xlsx"),
  })
  .superRefine(ordered);
