import { z } from "zod";
import {
  bookerWiseLedgerDefaultClientLimit,
  bookerWiseLedgerDefaultLimit,
  bookerWiseLedgerMaxClientLimit,
  bookerWiseLedgerMaxLimit,
  bookerWiseLedgerSortFields,
} from "../../../../constants/BookerWiseLedger.constants.js";

const day = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

const objectId = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, "Invalid id");

const optionalObjectId = z.preprocess((value) => {
  if (value == null || value === "") return null;
  const text = String(value).trim();
  if (!text || text.toLowerCase() === "all") return null;
  return text;
}, z.union([objectId, z.null()]).default(null));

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
  orderBookerId: objectId,
  clientId: optionalObjectId,
  search: z.string().trim().max(120).default(""),
  printedBy: z.string().trim().max(120).default(""),
};

export const bookerWiseLedgerQuerySchema = z
  .object({
    ...filters,
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(bookerWiseLedgerMaxLimit)
      .default(bookerWiseLedgerDefaultLimit),
    clientPage: z.coerce.number().int().min(1).default(1),
    clientLimit: z.coerce
      .number()
      .int()
      .min(1)
      .max(bookerWiseLedgerMaxClientLimit)
      .default(bookerWiseLedgerDefaultClientLimit),
    sortBy: z.enum(bookerWiseLedgerSortFields).default("date"),
    sortDir: z.enum(["asc", "desc"]).default("asc"),
  })
  .superRefine(ordered);

export const bookerWiseLedgerExportSchema = z
  .object({
    ...filters,
    format: z.enum(["xlsx", "csv", "json"]).default("xlsx"),
    sortBy: z.enum(bookerWiseLedgerSortFields).default("date"),
    sortDir: z.enum(["asc", "desc"]).default("asc"),
  })
  .superRefine(ordered);
