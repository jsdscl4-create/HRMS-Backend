import z from "zod";

// form khali field "" bhejta hai, usay "bheja hi nahi" samjho
const blank = (v) => (v === "" || v === null ? undefined : v);

const objectId = (label) =>
  z
    .string({ message: `${label} is required!` })
    .regex(/^[a-fA-F0-9]{24}$/, `${label} is invalid!`);

const optStr = (label, max = 100) =>
  z.preprocess(
    blank,
    z
      .string({ message: `${label} must be text` })
      .trim()
      .max(max, `${label} is too long`)
      .optional(),
  );

// code aur mastercode backend banata hai, is liye yahan nahi hain (.strict() unhe reject karta hai)
const brandShape = {
  BrandName: z.string().trim().min(1, "Brand name is required!").max(200),
  // lowercase: Mongo ki _id lowercase hoti hai, comparison me galat mismatch na ho
  category: objectId("Category").transform((v) => v.toLowerCase()),
  salesFlowRef: optStr("Sales flow ref"),
  CodeRef: optStr("Code ref"),
};

export const createBrandSchema = z.object(brandShape).strict();

export const bulkCreateBrandSchema = z
  .object({
    brands: z
      .array(createBrandSchema, { message: "Brands must be a list" })
      .min(1, "At least 1 brand is required")
      .max(500, "Maximum 500 brands at a time"),
  })
  .strict()
  .superRefine(({ brands }, ctx) => {
    // DB me (category + BrandName) aur CodeRef unique hain, list me bhi repeat nahi hone chahiye
    const seenPairs = new Map();
    const seenRefs = new Map();
    brands.forEach((b, i) => {
      const key = `${b.category}|${b.BrandName}`;
      if (seenPairs.has(key)) {
        ctx.addIssue({
          code: "custom",
          path: ["brands"],
          message: `Row ${i + 1}: BrandName "${b.BrandName}" is repeated for the same category (same as row ${seenPairs.get(key) + 1})`,
        });
      } else seenPairs.set(key, i);

      if (b.CodeRef === undefined) return;
      if (seenRefs.has(b.CodeRef)) {
        ctx.addIssue({
          code: "custom",
          path: ["brands"],
          message: `Row ${i + 1}: CodeRef "${b.CodeRef}" is repeated (same as row ${seenRefs.get(b.CodeRef) + 1})`,
        });
      } else seenRefs.set(b.CodeRef, i);
    });
  });

// update me jo field bheji wohi badlegi
export const updateBrandSchema = z
  .object({ ...brandShape, brandId: objectId("Brand ID") })
  .partial({
    BrandName: true,
    category: true,
  })
  .strict();

export const deleteBrandSchema = z.object({
  brandId: objectId("Brand ID"),
});
