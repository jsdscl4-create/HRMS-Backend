import z from "zod";

// form khali field "" bhejta hai, usay "bheja hi nahi" samjho
const blank = (v) => (v === "" || v === null ? undefined : v);

const optStr = (label) =>
  z.preprocess(
    blank,
    z
      .string({ message: `${label} must be text` })
      .trim()
      .max(200, `${label} is too long`)
      .optional(),
  );

const objectId = (label) =>
  z
    .string({ message: `${label} is required!` })
    .regex(/^[a-fA-F0-9]{24}$/, `${label} is invalid!`);

// optional ref field: khali "" ko "bheja hi nahi" samjho, warna 24 hex id honi chahiye
const optObjectId = (label) => z.preprocess(blank, objectId(label).optional());

// required ref: khali "" ko "bheja hi nahi" samjho taake "is required!" aaye
const reqObjectId = (label) => z.preprocess(blank, objectId(label));

// dusre models ki _id wali fields
const requiredRefFields = ["ChannelType", "Chanel", "SubChannel"];
const refFields = ["Terrotory", "Locality", "Store"];

// sab optional text fields (model ki fields jese hain waise hi naam)
const textFields = [
  "phone",
  "SalesFlowRef",
  "Address",
  "NTN",
  "STN",
  "Fax",
  "WebSite",
  "ShopOwner",
  "ShopRegisterDate",
  "AdvanceTaxApply",
  "Filler",
  "Registered",
  "Status",
  "TTS",
  "TradeActivity",
  "VDS",
  "Tradeoffer",
  "JBP",
  "OwnerCnic",
  "PriceList",
];

const customerShape = {
  CutomerName: z.string().trim().min(1, "Customer name is required!"),
  email: z.preprocess(
    blank,
    z.string().trim().toLowerCase().email("Email is invalid").optional(),
  ),
  // vendors ki _id ki list
  Vendor: z
    .array(objectId("Vendor"), { message: "Vendor must be a list" })
    .min(1, "At least 1 Vendor is required")
    .refine((a) => new Set(a).size === a.length, "Vendor has duplicates"),
  ...Object.fromEntries(requiredRefFields.map((f) => [f, reqObjectId(f)])),
  ...Object.fromEntries(refFields.map((f) => [f, optObjectId(f)])),
  ...Object.fromEntries(textFields.map((f) => [f, optStr(f)])),
};

export const createCustomerSchema = z.object(customerShape).strict();

export const bulkCreateCustomerSchema = z
  .object({
    customers: z
      .array(createCustomerSchema, { message: "Customers must be a list" })
      .min(1, "At least 1 customer is required")
      .max(500, "Maximum 500 customers at a time"),
  })
  .strict();

// update me jo field bheji wohi badlegi
export const updateCustomerSchema = z
  .object({ ...customerShape, customerId: objectId("Customer ID") })
  .partial({
    CutomerName: true,
    Vendor: true,
    ChannelType: true,
    Chanel: true,
    SubChannel: true,
  })
  .strict();

export const deleteCustomerSchema = z.object({
  customerId: objectId("Customer ID"),
});
