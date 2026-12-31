import z from "zod";
import { hasDuplicates } from "../../../../utils/index.js";

const objectId = (label) =>
  z
    .string({ message: `${label} is required!` })
    .regex(/^[a-fA-F0-9]{24}$/, `${label} is invalid!`);

const name = z
  .string({ message: "Zone name is required!" })
  .trim()
  .min(1, "Zone name is required!");

const zoneShape = {
  ZoneName: name,
  Region: objectId("Region"),
};

export const createZoneSchema = z.object(zoneShape).strict();

// bulk: { entries: [{ ZoneName, Region }, ...] }
export const bulkCreateZoneSchema = z
  .object({
    entries: z
      .array(createZoneSchema, { message: "Entries must be a list" })
      .min(1, "At least 1 entry is required!")
      .max(100, "Maximum 100 entries allowed!"),
  })
  .strict()
  .refine((d) => !hasDuplicates(d.entries.map((e) => e.ZoneName)), {
    path: ["entries"],
    message: "Duplicate zone names in entries!",
  });

export const updateZoneSchema = z
  .object({
    zoneId: objectId("Zone ID"),
    ZoneName: name.optional(),
    Region: objectId("Region").optional(),
  })
  .strict()
  .refine((d) => d.ZoneName !== undefined || d.Region !== undefined, {
    message: "At least one field is required",
  });

export const deleteZoneSchema = z.object({
  zoneId: objectId("Zone ID"),
});
