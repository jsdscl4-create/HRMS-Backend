import z from "zod";

const objectId = (label) =>
  z
    .string({ message: `${label} is required!` })
    .regex(/^[a-fA-F0-9]{24}$/, `${label} is invalid!`);

export const updateTotalProductRateSchema = z
  .object({
    totalProductId: objectId("Total product ID"),
    AvgRate: z.coerce.number({ message: "Avg rate is required" }).min(0),
  })
  .strict();
