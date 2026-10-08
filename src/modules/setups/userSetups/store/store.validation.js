import z from "zod";

const objectId = (label) =>
  z
    .string({ message: `${label} is required!` })
    .regex(/^[a-fA-F0-9]{24}$/, `${label} is invalid!`);

const storeShape = {
  StoreName: z.string().trim().min(1, "Store name is required!"),
  Location: objectId("Location"),
  BalanceFromAging: z.boolean().optional(),
  StockWithoutTax: z.boolean().optional(),
  isActive: z.boolean().optional(),
};

export const createStoreSchema = z.object(storeShape).strict();

// update me jo field bheji wohi badlegi
export const updateStoreSchema = z
  .object({ ...storeShape, storeId: objectId("Store ID") })
  .partial({
    StoreName: true,
    Location: true,
  })
  .strict();

export const deleteStoreSchema = z.object({
  storeId: objectId("Store ID"),
});
