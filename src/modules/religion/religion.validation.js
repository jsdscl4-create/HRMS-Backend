import z from "zod";

export const createReligionSchema = z.object({
  code: z.string().min(1, "Religion code is required!"),
  name: z.string().min(1, "Religion name is required!"),
  description: z.string().optional(),
});

export const updateReligionSchema = z.object({
  name: z.string().min(1, "Religion name is required!"),
  religionId: z.string().min(1, "Religion id is required!"),
});

export const deleteReligionSchema = z.object({
  religionId: z.string().min(1, "Religion id is required!"),
});
