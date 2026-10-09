import z from "zod";
import { hasDuplicates } from "../../../../utils/index.js";

const objectId = (label) =>
  z
    .string({ message: `${label} is required!` })
    .regex(/^[a-fA-F0-9]{24}$/, `${label} is invalid!`);

const name = z
  .string({ message: "Territory name is required!" })
  .trim()
  .min(1, "Territory name is required!");

export const createTerritorySchema = z.object({ TerrotoryName: name }).strict();

// bulk: { entries: [{ TerrotoryName }, ...] }
export const bulkCreateTerritorySchema = z
  .object({
    entries: z
      .array(createTerritorySchema, { message: "Entries must be a list" })
      .min(1, "At least 1 entry is required!")
      .max(100, "Maximum 100 entries allowed!"),
  })
  .strict()
  .refine((d) => !hasDuplicates(d.entries.map((e) => e.TerrotoryName)), {
    path: ["entries"],
    message: "Duplicate territory names in entries!",
  });

export const updateTerritorySchema = z
  .object({ territoryId: objectId("Territory ID"), TerrotoryName: name })
  .strict();

export const deleteTerritorySchema = z.object({
  territoryId: objectId("Territory ID"),
});
