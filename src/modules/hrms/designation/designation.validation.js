import z from "zod";

export const createDesignationSchema = z.object({
  name: z.string().min(1, "designation name is required!"),
  description: z.string().optional(),
});

export const updateDesignationSchema = z.object({
  name: z.string().min(1, "designation name is required!"),
  designationId: z.string().min(1, "designation ID is required!"),
});

export const deleteDesignationSchema = z.object({
  designationId: z.string().min(1, "designation ID is required!"),
});
