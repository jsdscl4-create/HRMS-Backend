import z from "zod";

// ---------- helpers ----------
// form khali field "" bhejta hai, usay "bheja hi nahi" samjho
const blank = (v) => (v === "" || v === null ? undefined : v);

const objectId = (label) =>
  z
    .string({ message: `${label} is required!` })
    .regex(/^[a-fA-F0-9]{24}$/, `${label} is invalid!`);

const optStr = (label, max = 200) =>
  z.preprocess((v) => {
    if (v === "" || v === null || v === undefined) return undefined;
    // type=number inputs / JSON may send digits as numbers (e.g. ContactPerson)
    return String(v).trim() || undefined;
  }, z.string().max(max, `${label} is too long`).optional());

// frontend number string me bhi bhej sakta hai ("10"), is liye coerce
const optAmount = (label) =>
  z.preprocess(
    blank,
    z.coerce
      .number({ message: `${label} must be a number` })
      .min(0, `${label} cannot be negative`)
      .optional(),
  );

const optPercent = (label) =>
  z.preprocess(
    blank,
    z.coerce
      .number({ message: `${label} must be a number` })
      .min(0, `${label} cannot be negative`)
      .max(100, `${label} cannot be more than 100`)
      .optional(),
  );

const email = z.preprocess(
  blank,
  z
    .string()
    .trim()
    .toLowerCase()
    .max(254, "Email is too long")
    .email("Email is invalid")
    .optional(),
);

const normalizePhone = (v) => {
  if (v === "" || v === null || v === undefined) return undefined;
  let digits = String(v).replace(/\D/g, "");
  if (!digits) return undefined;
  if (digits.startsWith("92") && digits.length >= 12) {
    digits = `0${digits.slice(2)}`;
  } else if (!digits.startsWith("0")) {
    digits = `0${digits}`;
  }
  return digits.slice(0, 20);
};

const phone = z.preprocess(
  normalizePhone,
  z.string().regex(/^\d{7,20}$/, "Phone number is invalid").optional(),
);

const purchaseDate = z.preprocess(
  blank,
  z.coerce.date({ message: "Purchase date is invalid" }).optional(),
);

const storeList = z
  .array(objectId("Store"), { message: "Store must be a list" })
  .refine((a) => new Set(a).size === a.length, "Store has duplicates");

// ---------- vendor shape ----------
const vendorShape = {
  VendorName: z.string().trim().min(1, "Vendor name is required!").max(200),
  phone,
  email,
  Address: optStr("Address", 500),
  NTN: optStr("NTN", 50),
  STN: optStr("STN", 50),
  Fax: optStr("Fax", 50),
  WebSite: optStr("Website"),
  ContactPerson: optStr("Contact person", 100),
  PurchaseDate: purchaseDate,
  Zone: optStr("Zone", 100),
  Department: optStr("Department", 100),
  Transport: optStr("Transport", 100),
  PriceList: optStr("Price list", 100),
  DepPercent: optPercent("Dep percent"),
  TargetedDiscountPercent: optPercent("Targeted discount percent"),
  TargetedDiscount: optAmount("Targeted discount"),
  CashDiscountPercent: optPercent("Cash discount percent"),
  CashDiscountAmount: optAmount("Cash discount amount"),
  AdvanceDiscountPercent: optPercent("Advance discount percent"),
  AdvanceDiscountAmount: optAmount("Advance discount amount"),
  salesFlowRef: z
    .string()
    .trim()
    .min(1, "Sales flow ref is required!")
    .max(100, "Sales flow ref is too long"),
  ShortCode: z
    .string()
    .trim()
    .min(1, "Short code is required!")
    .max(50, "Short code is too long"),
  Store: storeList.optional(),
};

export const createVendorSchema = z.object(vendorShape).strict();

// list ke andar ek hi value do baar na ho (DB me ye fields unique hain)
const UNIQUE_FIELDS = ["VendorName", "ShortCode", "salesFlowRef"];

export const bulkCreateVendorSchema = z
  .object({
    vendors: z
      .array(createVendorSchema, { message: "Vendors must be a list" })
      .min(1, "At least 1 vendor is required")
      .max(500, "Maximum 500 vendors at a time"),
  })
  .strict()
  .superRefine(({ vendors }, ctx) => {
    for (const field of UNIQUE_FIELDS) {
      const seen = new Map();
      vendors.forEach((v, i) => {
        const value = v[field];
        if (value === undefined) return;
        if (seen.has(value)) {
          ctx.addIssue({
            code: "custom",
            path: ["vendors"],
            message: `Row ${i + 1}: ${field} "${value}" is repeated (same as row ${seen.get(value) + 1})`,
          });
        } else seen.set(value, i);
      });
    }
  });

// update me jo field bheji wohi badlegi
export const updateVendorSchema = z
  .object({ ...vendorShape, vendorId: objectId("Vendor ID") })
  .partial({ VendorName: true, ShortCode: true, salesFlowRef: true })
  .strict();

export const deleteVendorSchema = z.object({
  vendorId: objectId("Vendor ID"),
});
