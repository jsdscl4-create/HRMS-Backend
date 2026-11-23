import { z } from "zod";

export const financialYearSetActiveParamsSchema = z.object({
  id: z.string().min(1, "Financial year id is required"),
});

export const financialYearValidateBodySchema = z.object({
  date: z.string().min(1, "Date is required"),
});
