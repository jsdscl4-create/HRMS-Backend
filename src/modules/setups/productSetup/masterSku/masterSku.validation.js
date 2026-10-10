import z from "zod";

const objectId = (label) =>
  z
    .string({ message: `${label} is required!` })
    .regex(/^[a-fA-F0-9]{24}$/, `${label} is invalid!`);

// code aur mastercode backend banata hai, is liye yahan nahi hain (.strict() unhe reject karta hai)
const masterSkuShape = {
  MasterSkuName: z
    .string()
    .trim()
    .min(1, "Master SKU name is required!")
    .max(200),
  // lowercase: Mongo ki _id lowercase hoti hai, comparison me galat mismatch na ho
  Brand: objectId("Brand").transform((v) => v.toLowerCase()),
  // model me required hai
  salesFlowRef: z
    .string({ message: "Sales flow ref is required!" })
    .trim()
    .min(1, "Sales flow ref is required!")
    .max(100, "Sales flow ref is too long"),
};

export const createMasterSkuSchema = z.object(masterSkuShape).strict();

export const bulkCreateMasterSkuSchema = z
  .object({
    masterSkus: z
      .array(createMasterSkuSchema, { message: "Master SKUs must be a list" })
      .min(1, "At least 1 master SKU is required")
      .max(500, "Maximum 500 master SKUs at a time"),
  })
  .strict()
  .superRefine(({ masterSkus }, ctx) => {
    // DB me (Brand + MasterSkuName) unique hai, list me bhi repeat nahi hona chahiye
    const seen = new Map();
    masterSkus.forEach((m, i) => {
      const key = `${m.Brand}|${m.MasterSkuName}`;
      if (seen.has(key)) {
        ctx.addIssue({
          code: "custom",
          path: ["masterSkus"],
          message: `Row ${i + 1}: MasterSkuName "${m.MasterSkuName}" is repeated for the same brand (same as row ${seen.get(key) + 1})`,
        });
      } else seen.set(key, i);
    });
  });

// update me jo field bheji wohi badlegi
export const updateMasterSkuSchema = z
  .object({ ...masterSkuShape, masterSkuId: objectId("Master SKU ID") })
  .partial({
    MasterSkuName: true,
    Brand: true,
    salesFlowRef: true,
  })
  .strict();

export const deleteMasterSkuSchema = z.object({
  masterSkuId: objectId("Master SKU ID"),
});
