import { z } from "zod";

const emptyToUndef = (value) => {
  if (value == null) return undefined;
  if (typeof value === "string" && !value.trim()) return undefined;
  return value;
};

const optionalId = z.preprocess(
  emptyToUndef,
  z.string().regex(/^[a-fA-F0-9]{24}$/).optional(),
);

const optionalString = z.preprocess(
  (value) => (value == null ? "" : String(value).trim()),
  z.string().optional().default(""),
);

const optionalNumber = z.preprocess((value) => {
  if (value == null || value === "") return 0;
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}, z.number());

const requiredNumber = z.preprocess((value) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : NaN;
}, z.number({ error: "Purchase cost is required" }));

export const createFixedAssetSchema = z.object({
  AssetName: z.string().trim().min(1, "Asset name is required"),
  AssetCode: optionalString,
  AssetCategory: optionalString,
  Description: optionalString,
  Location: optionalId,
  Store: optionalId,
  SerialNumber: optionalString,
  Model: optionalString,
  Manufacturer: optionalString,
  Condition: z
    .enum(["New", "Good", "Fair", "Poor"])
    .optional()
    .default("New"),
  Status: z
    .enum(["Active", "Inactive", "Disposed"])
    .optional()
    .default("Active"),
  PurchaseCost: requiredNumber,
  PurchaseDate: z.string().trim().min(1, "Purchase date is required"),
  SalvageValue: optionalNumber,
  UsefulLife: optionalNumber,
  DepreciationMethod: z
    .enum([
      "Straight Line",
      "Declining Balance",
      "Double Declining",
      "Units of Production",
    ])
    .optional()
    .default("Straight Line"),
  DepreciationRate: optionalNumber,
  AnnualDepreciation: optionalNumber,
  MonthlyDepreciation: optionalNumber,
  DepreciationAccount: optionalId,
  AccumulatedDepreciationAccount: optionalId,
  AccumulatedDepreciation: optionalNumber,
  BookValue: z.preprocess((value) => {
    if (value == null || value === "") return undefined;
    const n = Number(value);
    return Number.isFinite(n) ? n : undefined;
  }, z.number().optional()),
  PostedDepValue: optionalNumber,
  Vendor: optionalId,
  PurchaseOrderNo: optionalString,
  InvoiceNumber: optionalString,
  WarrantyStartDate: optionalString,
  WarrantyEndDate: optionalString,
  InsurancePolicyNo: optionalString,
  InsuranceExpiry: optionalString,
  LastMaintenanceDate: optionalString,
  NextMaintenanceDate: optionalString,
  Remarks: optionalString,
});

export const postDepreciationSchema = z.object({
  PostingDate: z.string().trim().min(1, "Posting date is required"),
  assetIds: z
    .array(z.string().regex(/^[a-fA-F0-9]{24}$/))
    .optional()
    .default([]),
});

export const depreciationPreviewSchema = z.object({
  postingDate: z.string().trim().optional().default(""),
  assetIds: z
    .union([
      z.array(z.string().regex(/^[a-fA-F0-9]{24}$/)),
      z.string(),
    ])
    .optional()
    .transform((value) => {
      if (Array.isArray(value)) return value;
      if (!value) return [];
      return String(value)
        .split(",")
        .map((part) => part.trim())
        .filter((part) => /^[a-fA-F0-9]{24}$/.test(part));
    }),
});
