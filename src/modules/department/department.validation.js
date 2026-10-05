import z from "zod";

export const createDepartmentSchema = z.object({
  name: z.string().min(1, "Department name is required!"),
  description: z.string().optional(),
});

export const updateDepartmentSchema = z.object({
  name: z.string().min(1, "Department name is required!"),
  departmentId: z.string().min(1, "Department id is required!"),
});

export const deleteDepartmentSchema = z.object({
  departmentId: z.string().min(1, "Department id is required!"),
});
