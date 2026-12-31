import z from "zod";

const name = z
  .string({ message: "Designation name is required!" })
  .trim()
  .min(1, "Designation name is required!")
  .max(100, "Designation name is too long");

const description = z.string().trim().max(500, "Description is too long");

// "" / null = no department
const departmentId = z.preprocess(
  (value) => (value === "" ? null : value),
  z.string().min(1).nullable(),
);

// code is server generated — never accepted from the client
export const createDesignationSchema = z.object({
  name,
  description: description.optional(),
  departmentId: departmentId.optional(),
});

export const updateDesignationSchema = z.object({
  name: name.optional(),
  description: description.optional(),
  departmentId: departmentId.optional(),
  designationId: z.string().min(1, "designation ID is required!"),
});

export const deleteDesignationSchema = z.object({
  designationId: z.string().min(1, "designation ID is required!"),
});