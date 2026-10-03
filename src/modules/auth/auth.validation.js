import z from "zod";

export const loginSchema = z.object({
  firstname: z.string().min(1, "Name is required!"),
  password: z.string().min(3, "Password is required!"),
});
