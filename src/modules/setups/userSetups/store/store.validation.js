import z from "zod";

const objectId = (label) =>
  z
    .string({ message: `${label} is required!` })
    .regex(/^[a-fA-F0-9]{24}$/, `${label} is invalid!`);

const idList = (label, { min = 0 } = {}) =>
  z
    .array(objectId(label), { message: `${label} must be a list` })
    .min(min, `At least ${min} ${label} is required`)
    .refine((a) => new Set(a).size === a.length, `${label} has duplicates`);

/** Accept legacy single Location id or Location id[]. */
const locationList = z.preprocess((value) => {
  if (value == null || value === "") return [];
  if (Array.isArray(value)) return value;
  return [value];
}, idList("Location", { min: 1 }));

const storeShape = {
  StoreName: z.string().trim().min(1, "Store name is required!"),
  Location: locationList,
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
