import z from "zod";
import { hasDuplicates } from "../../../../utils/index.js";

const objectId = (label) =>
  z
    .string({ message: `${label} is required!` })
    .regex(/^[a-fA-F0-9]{24}$/, `${label} is invalid!`);

const regionShape = {
  RegionName: z
    .string({ message: "Region name is required!" })
    .trim()
    .min(1, "Region name is required!"),
  // group ki _id
  Group: objectId("Group"),
};

export const createRegionSchema = z.object(regionShape).strict();

// bulk: { entries: [{ RegionName, Group }, ...] }
export const bulkCreateRegionSchema = z
  .object({
    entries: z
      .array(createRegionSchema, { message: "Entries must be a list" })
      .min(1, "At least 1 entry is required!")
      .max(100, "Maximum 100 entries allowed!"),
  })
  .strict()
  .refine((d) => !hasDuplicates(d.entries.map((e) => e.RegionName)), {
    path: ["entries"],
    message: "Duplicate region names in entries!",
  });

// update me jo field bheji wohi badlegi
export const updateRegionSchema = z
  .object(regionShape)
  .partial()
  .extend({ regionId: objectId("Region ID") })
  .strict()
  .refine((d) => Object.keys(d).length > 1, {
    message: "At least one field is required",
  });

export const deleteRegionSchema = z.object({
  regionId: objectId("Region ID"),
});
