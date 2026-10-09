import z from "zod";
import { hasDuplicates } from "../../../../utils/index.js";

const objectId = (label) =>
  z
    .string({ message: `${label} is required!` })
    .regex(/^[a-fA-F0-9]{24}$/, `${label} is invalid!`);

const name = z
  .string({ message: "Town name is required!" })
  .trim()
  .min(1, "Town name is required!");

export const createTownSchema = z.object({ TownName: name }).strict();

// bulk: { entries: [{ TownName }, ...] }
export const bulkCreateTownSchema = z
  .object({
    entries: z
      .array(createTownSchema, { message: "Entries must be a list" })
      .min(1, "At least 1 entry is required!")
      .max(100, "Maximum 100 entries allowed!"),
  })
  .strict()
  .refine((d) => !hasDuplicates(d.entries.map((e) => e.TownName)), {
    path: ["entries"],
    message: "Duplicate town names in entries!",
  });

export const updateTownSchema = z
  .object({ townId: objectId("Town ID"), TownName: name })
  .strict();

export const deleteTownSchema = z.object({
  townId: objectId("Town ID"),
});
