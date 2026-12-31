import z from "zod";

const name = z
  .string({ message: "Department name is required!" })
  .trim()
  .min(1, "Department name is required!")
  .max(100, "Department name is too long");

const description = z.string().trim().max(500, "Description is too long");
const status = z.enum(["active", "inactive"], {
  message: "Status must be active or inactive",
});

// code is server generated — never accepted from the client
export const createDepartmentSchema = z.object({
  name,
  description: description.optional(),
  status: status.optional(),
});

export const updateDepartmentSchema = z.object({
  name: name.optional(),
  description: description.optional(),
  status: status.optional(),
  departmentId: z.string().min(1, "Department ID is required!"),
});

export const deleteDepartmentSchema = z.object({
  departmentId: z.string().min(1, "Department ID is required!"),
});
