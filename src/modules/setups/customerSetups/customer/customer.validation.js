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
  "Terrotory",
  "Locality",
  "ChannelType",
  "Chanel",
  "SubChannel",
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
  "Store",
];

const customerShape = {
  CutomerName: z.string().trim().min(1, "Customer name is required!"),
  email: z.preprocess(
    blank,
    z.string().trim().toLowerCase().email("Email is invalid").optional(),
  ),
  Vendor: z
    .array(z.string().trim().min(1, "Vendor cannot be empty"), {
      message: "Vendor must be a list",
    })
    .min(1, "At least 1 Vendor is required"),
  ...Object.fromEntries(textFields.map((f) => [f, optStr(f)])),
};

export const createCustomerSchema = z.object(customerShape).strict();

// update me jo field bheji wohi badlegi
export const updateCustomerSchema = z
  .object({ ...customerShape, customerId: objectId("Customer ID") })
  .partial({ CutomerName: true, Vendor: true })
  .strict();

export const deleteCustomerSchema = z.object({
  customerId: objectId("Customer ID"),
});
