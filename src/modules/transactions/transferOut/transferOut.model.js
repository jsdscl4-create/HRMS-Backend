import mongoose from "mongoose";
import { REFS } from "../../../model/user.model.js";

const { Schema } = mongoose;

const transferItemSchema = new Schema(
  {
    id: Number,
    product: {
      type: Schema.Types.ObjectId,
      ref: REFS.sku,
      required: true,
    },
    carton: { type: Number, default: 0, min: 0 },
    box: { type: Number, default: 0, min: 0 },
    unit: { type: Number, default: 0, min: 0 },
    totalBox: { type: Number, required: true, min: 0 },
    Rate: { type: Number, default: 0, min: 0 },
    value: { type: Number, default: 0 },
    GrossAmount: { type: Number, default: 0, min: 0 },
    Reason: { type: String, default: "", trim: true },
  },
  { _id: false },
);

const inventoryTransferOutSchema = new Schema(
  {
    TransferCode: { type: String, required: true, unique: true, trim: true },
    SalesFlowRef: { type: String, required: true, unique: true, trim: true },
    TransferOutDate: { type: String, required: true, trim: true },
    TransferType: {
      type: String,
      required: true,
      enum: ["External Transfer", "Internal Transfer"],
      trim: true,
    },

    // External Transfer: null/empty — Internal Transfer: required
    LocationFrom: {
      type: Schema.Types.ObjectId,
      ref: REFS.location,
      default: null,
    },
    StoreFrom: {
      type: Schema.Types.ObjectId,
      ref: REFS.store,
      default: null,
    },

    // destination warehouse (Internal) / shipping warehouse for External
    LocationTo: {
      type: Schema.Types.ObjectId,
      ref: REFS.location,
      required: true,
    },
    StoreTo: {
      type: Schema.Types.ObjectId,
      ref: REFS.store,
      required: true,
    },

    Account: {
      type: Schema.Types.ObjectId,
      ref: REFS.chartOfAccount,
      default: null,
    },
    salesInvoice: {
      type: Schema.Types.ObjectId,
      ref: REFS.salesInvoice,
      default: null,
    },

    TransferData: {
      type: [transferItemSchema],
      required: true,
      validate: [
        (v) => Array.isArray(v) && v.length > 0,
        "At least one product is required",
      ],
    },

    PostStatus: { type: Boolean, required: true, default: false },
    VoucherRef: { type: String, trim: true, unique: true, sparse: true },
    /**
     * Internal only: "sourceOnly" = create minus From; dest stock on TI Receive.
     * Missing/legacy = old create that also plussed To.
     */
    InternalStockMode: {
      type: String,
      enum: ["sourceOnly", "legacy"],
    },
    createdBy: { type: Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true, collection: "inventorytransferouts" },
);

inventoryTransferOutSchema.index({ StoreTo: 1, TransferOutDate: 1 });
inventoryTransferOutSchema.index({ TransferType: 1, TransferOutDate: 1 });

export const InventoryTransferOut = mongoose.model(
  REFS.inventoryTransferOut,
  inventoryTransferOutSchema,
);
