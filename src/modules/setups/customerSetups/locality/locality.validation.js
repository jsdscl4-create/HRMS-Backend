import z from "zod";
import { hasDuplicates } from "../../../../utils/index.js";

const objectId = (label) =>
  z
    .string({ message: `${label} is required!` })
    .regex(/^[a-fA-F0-9]{24}$/, `${label} is invalid!`);

const name = z
  .string({ message: "Locality name is required!" })
  .trim()
  .min(1, "Locality name is required!");

export const createLocalitySchema = z.object({ LocalityName: name }).strict();

// bulk: { entries: [{ LocalityName }, ...] }
export const bulkCreateLocalitySchema = z
  .object({
    entries: z
      .array(createLocalitySchema, { message: "Entries must be a list" })
      .min(1, "At least 1 entry is required!")
      .max(100, "Maximum 100 entries allowed!"),
  })
  .strict()
  .refine((d) => !hasDuplicates(d.entries.map((e) => e.LocalityName)), {
    path: ["entries"],
    message: "Duplicate locality names in entries!",
  });

export const updateLocalitySchema = z
  .object({ localityId: objectId("Locality ID"), LocalityName: name })
  .strict();

export const deleteLocalitySchema = z.object({
  localityId: objectId("Locality ID"),
});
