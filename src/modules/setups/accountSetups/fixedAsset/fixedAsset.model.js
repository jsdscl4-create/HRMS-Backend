import mongoose from "mongoose";
import { REFS } from "../../../../model/user.model.js";

const objectId = (ref, required = false) => ({
  type: mongoose.Schema.Types.ObjectId,
  ref,
  required,
  default: null,
});

const fixedAssetSchema = new mongoose.Schema(
  {
    AssetName: { type: String, required: true, trim: true },
    AssetCode: { type: String, required: true, unique: true, trim: true },
    AssetCategory: { type: String, trim: true, default: "" },
    Description: { type: String, trim: true, default: "" },
    Location: objectId(REFS.location),
    Store: objectId(REFS.store),
    SerialNumber: { type: String, trim: true, default: "" },
    Model: { type: String, trim: true, default: "" },
    Manufacturer: { type: String, trim: true, default: "" },
    Condition: {
      type: String,
      enum: ["New", "Good", "Fair", "Poor"],
      default: "New",
    },
    Status: {
      type: String,
      enum: ["Active", "Inactive", "Disposed"],
      default: "Active",
      index: true,
    },

    PurchaseCost: { type: Number, required: true, default: 0 },
    PurchaseDate: { type: String, required: true, trim: true },
    SalvageValue: { type: Number, default: 0 },
    UsefulLife: { type: Number, default: 0 },
    DepreciationMethod: {
      type: String,
      enum: [
        "Straight Line",
        "Declining Balance",
        "Double Declining",
        "Units of Production",
      ],
      default: "Straight Line",
    },
    DepreciationRate: { type: Number, default: 0 },
    AnnualDepreciation: { type: Number, default: 0 },
    MonthlyDepreciation: { type: Number, default: 0 },
    DepreciationAccount: objectId(REFS.chartOfAccount),
    AccumulatedDepreciationAccount: objectId(REFS.chartOfAccount),
    AccumulatedDepreciation: { type: Number, default: 0 },
    BookValue: { type: Number, default: 0 },
    PostedDepValue: { type: Number, default: 0 },
    /** YYYY-MM-DD of last depreciation JV post (same-month guard). */
    LastDepreciationDate: { type: String, trim: true, default: "" },

    Vendor: objectId(REFS.vendor),
    PurchaseOrderNo: { type: String, trim: true, default: "" },
    InvoiceNumber: { type: String, trim: true, default: "" },
    WarrantyStartDate: { type: String, trim: true, default: "" },
    WarrantyEndDate: { type: String, trim: true, default: "" },
    InsurancePolicyNo: { type: String, trim: true, default: "" },
    InsuranceExpiry: { type: String, trim: true, default: "" },
    LastMaintenanceDate: { type: String, trim: true, default: "" },
    NextMaintenanceDate: { type: String, trim: true, default: "" },
    Remarks: { type: String, trim: true, default: "" },

    softDelete: { type: Boolean, default: false },
    createdBy: objectId(REFS.user),
    updatedBy: objectId(REFS.user),
  },
  { timestamps: true, collection: "fixedassets" },
);

fixedAssetSchema.index({ AssetCategory: 1 });
fixedAssetSchema.index({ Status: 1, softDelete: 1 });

export const FixedAsset = mongoose.model("FixedAsset", fixedAssetSchema);
