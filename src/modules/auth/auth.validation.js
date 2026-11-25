import z from "zod";

export const loginSchema = z.object({
  firstname: z.string().min(1, "Name is required!"),
  password: z.string().min(3, "Password is required!"),
});

export const changePasswordSchema = z
  .object({
    password: z
      .string({ message: "Password is required" })
      .min(3, "Password must be at least 3 characters"),
    confirmPassword: z
      .string({ message: "Confirm password is required" })
      .min(1, "Confirm password is required"),
  })
  .strict()
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  })
  .transform(({ confirmPassword: _confirm, ...rest }) => rest);
