import z from "zod";

const objectId = (label) =>
  z
    .string({ message: `${label} is required!` })
    .regex(/^[a-fA-F0-9]{24}$/, `${label} is invalid!`);

// frontend number string me bhi bhej sakta hai ("10.5"), is liye coerce
const amount = (label) =>
  z.coerce
    .number({ message: `${label} is required!` })
    .min(0, `${label} cannot be negative`);

const percent = (label) =>
  amount(label).max(100, `${label} cannot be more than 100`);

// ek row: from se to bada hona chahiye
const slabRow = z
  .object({
    from: amount("Row from"),
    to: amount("Row to"),
    percentage: percent("Row percentage"),
  })
  .strict()
  .refine((r) => r.to > r.from, {
    path: ["to"],
    message: "Row 'to' must be greater than 'from'",
  });

const slabRows = z
  .array(slabRow, { message: "Slab rows must be a list" })
  .min(1, "Slab rows cannot be empty");

const slabShape = {
  // lowercase: Mongo ki _id lowercase hoti hai, comparison me galat mismatch na ho
  priceList: objectId("Price list").transform((v) => v.toLowerCase()),
  fromAmount: amount("From amount"),
  toAmount: amount("To amount"),
  maxPercentage: percent("Max percentage"),
  slabRows,
  status: z.enum(["Active", "InActive"], {
    message: "Status must be Active or InActive",
  }),
};

export const createSlabSchema = z
  .object({ ...slabShape, status: slabShape.status.optional() })
  .strict()
  .refine((d) => d.toAmount > d.fromAmount, {
    path: ["toAmount"],
    message: "To amount must be greater than from amount",
  });

// update me jo field bheji wohi badlegi (slabRows bheji to poori list badal jati hai, khali nahi ho sakti).
// from/to amount ka mukabla service me record ke saath hota hai, kyunke yahan sirf bheji hui fields hoti hain
export const updateSlabSchema = z
  .object({ ...slabShape, slabId: objectId("Slab ID") })
  .partial({
    priceList: true,
    fromAmount: true,
    toAmount: true,
    maxPercentage: true,
    slabRows: true,
    status: true,
  })
  .strict();

export const deleteSlabSchema = z.object({
  slabId: objectId("Slab ID"),
});
