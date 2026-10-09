import z from "zod";

// form khali field "" bhejta hai, usay "bheja hi nahi" samjho
const blank = (v) => (v === "" || v === null ? undefined : v);

const objectId = (label) =>
  z
    .string({ message: `${label} is required!` })
    .regex(/^[a-fA-F0-9]{24}$/, `${label} is invalid!`);

// code aur mastercode backend banata hai, is liye yahan nahi hain (.strict() unhe reject karta hai)
const categoryShape = {
  CategoryName: z.string().trim().min(1, "Category name is required!").max(200),
  // lowercase: Mongo ki _id lowercase hoti hai, comparison me galat mismatch na ho
  vendor: objectId("Vendor").transform((v) => v.toLowerCase()),
  salesFlowRef: z.preprocess(
    blank,
    z
      .string({ message: "Sales flow ref must be text" })
      .trim()
      .max(100, "Sales flow ref is too long")
      .optional(),
  ),
};

export const createCategorySchema = z.object(categoryShape).strict();

export const bulkCreateCategorySchema = z
  .object({
    categories: z
      .array(createCategorySchema, { message: "Categories must be a list" })
      .min(1, "At least 1 category is required")
      .max(500, "Maximum 500 categories at a time"),
  })
  .strict()
  .superRefine(({ categories }, ctx) => {
    // DB me (vendor + CategoryName) unique hai, list me bhi repeat nahi hona chahiye
    const seen = new Map();
    categories.forEach((c, i) => {
      const key = `${c.vendor}|${c.CategoryName}`;
      if (seen.has(key)) {
        ctx.addIssue({
          code: "custom",
          path: ["categories"],
          message: `Row ${i + 1}: CategoryName "${c.CategoryName}" is repeated for the same vendor (same as row ${seen.get(key) + 1})`,
        });
      } else seen.set(key, i);
    });
  });

// update me jo field bheji wohi badlegi
export const updateCategorySchema = z
  .object({ ...categoryShape, categoryId: objectId("Category ID") })
  .partial({
    CategoryName: true,
    vendor: true,
  })
  .strict();

export const deleteCategorySchema = z.object({
  categoryId: objectId("Category ID"),
});
