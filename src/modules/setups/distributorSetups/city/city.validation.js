import z from "zod";
import { hasDuplicates } from "../../../../utils/index.js";

const objectId = (label) =>
  z
    .string({ message: `${label} is required!` })
    .regex(/^[a-fA-F0-9]{24}$/, `${label} is invalid!`);

const cityShape = {
  // region ki _id
  Region: objectId("Region"),
  CityName: z
    .string({ message: "City name is required!" })
    .trim()
    .min(1, "City name is required!"),
};

export const createCitySchema = z.object(cityShape).strict();

// bulk: { entries: [{ Region, CityName }, ...] }
export const bulkCreateCitySchema = z
  .object({
    entries: z
      .array(createCitySchema, { message: "Entries must be a list" })
      .min(1, "At least 1 entry is required!")
      .max(100, "Maximum 100 entries allowed!"),
  })
  .strict()
  .refine((d) => !hasDuplicates(d.entries.map((e) => e.CityName)), {
    path: ["entries"],
    message: "Duplicate city names in entries!",
  });

// update me jo field bheji wohi badlegi
export const updateCitySchema = z
  .object(cityShape)
  .partial()
  .extend({ cityId: objectId("City ID") })
  .strict()
  .refine((d) => Object.keys(d).length > 1, {
    message: "At least one field is required",
  });

export const deleteCitySchema = z.object({
  cityId: objectId("City ID"),
});
