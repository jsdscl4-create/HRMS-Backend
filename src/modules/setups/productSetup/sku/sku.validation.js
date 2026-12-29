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

const reqStr = (label, max = 100) =>
  z
    .string({ message: `${label} is required!` })
    .trim()
    .min(1, `${label} is required!`)
    .max(max, `${label} is too long`);

// frontend number string me bhi bhej sakta hai ("12.5"), is liye coerce
const money = (label) =>
  z.coerce
    .number({ message: `${label} must be a number` })
    .min(0, `${label} cannot be negative`);

const reqMoney = (label) =>
  z.preprocess(
    blank,
    z.coerce
      .number({ message: `${label} is required!` })
      .min(0, `${label} cannot be negative`),
  );

const optMoney = (label) => z.preprocess(blank, money(label).optional());

const optPercent = (label) =>
  z.preprocess(
    blank,
    money(label).max(100, `${label} cannot be more than 100`).optional(),
  );

const count = (label) =>
  z.preprocess(
    blank,
    z.coerce
      .number({ message: `${label} is required!` })
      .int(`${label} must be a whole number`)
      .min(1, `${label} must be at least 1`),
  );

// form "true" / "false" string bhi bhejta hai
const optFlag = (label) =>
  z.preprocess(
    (v) => (v === "true" ? true : v === "false" ? false : blank(v)),
    z.boolean({ message: `${label} must be true or false` }).optional(),
  );

// code, mastercode aur CodeRef backend banata hai, is liye yahan nahi hain (.strict() unhe reject karta hai)
const skuShape = {
  ProductName: reqStr("Product name", 200),
  // lowercase: Mongo ki _id lowercase hoti hai, comparison me galat mismatch na ho
  MasterSKu: objectId("Master SKU").transform((v) => v.toLowerCase()),

  OpeningRate: reqMoney("Opening rate"),
  TPPurchase: reqMoney("TP purchase"),
  TPSale: reqMoney("TP sale"),
  SaleTaxAmount: optMoney("Sale tax amount"),
  SaleTaxPercent: optPercent("Sale tax percent"),
  SaleTaxBy: reqStr("Sale tax by", 50),
  RetailPrice: optMoney("Retail price"),

  BoxinCarton: count("Box in carton"),
  PcsinBox: count("Pcs in box"),

  salesFlowRef: optStr("Sales flow ref"),
  HSCODE: optStr("HS code", 50),
  GRAM: optMoney("Gram"),
  isForSND: optFlag("Is for SND"),
  IsSchemeRS: optFlag("Is Scheme RS"),
  SaleType: optStr("Sale type", 50),
  PurchaseDiscountPer: optPercent("Purchase discount percent"),
  OpenSindTo: optStr("Open SND to"),
  ToWholSale: optStr("To wholesale"),
  ToDistriButor: optStr("To distributor"),
};

export const createSkuSchema = z.object(skuShape).strict();

export const bulkCreateSkuSchema = z
  .object({
    skus: z
      .array(createSkuSchema, { message: "SKUs must be a list" })
      .min(1, "At least 1 SKU is required")
      .max(500, "Maximum 500 SKUs at a time"),
  })
  .strict()
  .superRefine(({ skus }, ctx) => {
    // DB me (MasterSKu + ProductName + salesFlowRef) unique hai, list me bhi repeat nahi hona chahiye.
    // naam wohi aur salesFlowRef alag ho to theek hai.
    // (CodeRef ka repeat check service me hota hai, kyunke wo vendor ke short code se banta hai)
    const seen = new Map();
    skus.forEach((s, i) => {
      const key = `${s.MasterSKu}|${s.ProductName}|${s.salesFlowRef ?? ""}`;
      if (seen.has(key)) {
        ctx.addIssue({
          code: "custom",
          path: ["skus"],
          message: `Row ${i + 1}: ProductName "${s.ProductName}"${s.salesFlowRef ? ` with salesFlowRef "${s.salesFlowRef}"` : ""} is repeated for the same master SKU (same as row ${seen.get(key) + 1})`,
        });
      } else seen.set(key, i);
    });
  });

// update me jo field bheji wohi badlegi
export const updateSkuSchema = z
  .object({ ...skuShape, skuId: objectId("SKU ID") })
  .partial({
    ProductName: true,
    MasterSKu: true,
    OpeningRate: true,
    TPPurchase: true,
    TPSale: true,
    SaleTaxBy: true,
    BoxinCarton: true,
    PcsinBox: true,
  })
  .strict();

export const deleteSkuSchema = z.object({
  skuId: objectId("SKU ID"),
});
