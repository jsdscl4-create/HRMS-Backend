import z from "zod";

export const createLocationSchema = z.object({
  LocationName: z.string().trim().min(1, "Location name is required!"),
});

export const updateLocationSchema = z.object({
  LocationName: z.string().trim().min(1, "Location name is required!"),
  locationId: z.string().min(1, "Location ID is required!"),
});

export const deleteLocationSchema = z.object({
  locationId: z.string().min(1, "Location ID is required!"),
});
