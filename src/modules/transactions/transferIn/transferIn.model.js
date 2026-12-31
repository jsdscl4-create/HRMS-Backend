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
    box: { type: Number, default: 0, min: 0 },
    totalBox: { type: Number, required: true, min: 0 },
    Rate: { type: Number, default: 0, min: 0 },
    GrossAmount: { type: Number, default: 0, min: 0 },
  },
  { _id: false },
);

const inventoryTransferInSchema = new Schema(
  {
    TransferCode: { type: String, required: true, unique: true, trim: true },
    SalesFlowRef: { type: String, required: true, unique: true, trim: true },
    TransferInDate: { type: String, required: true, trim: true },

    // Internal Transfer: required — External Transfer: null/empty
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

    // destination — always required for transfer in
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

    // External Transfer: supplier/party — Internal: null
    Account: {
      type: Schema.Types.ObjectId,
      ref: REFS.chartOfAccount,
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
    /** Set when auto-created from Internal Transfer Out post */
    TransferOutRef: {
      type: Schema.Types.ObjectId,
      ref: REFS.inventoryTransferOut,
      default: null,
    },
    TransferType: {
      type: String,
      required: true,
      enum: ["External Transfer", "Internal Transfer"],
      trim: true,
    },
    createdBy: { type: Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true, collection: "inventorytransferins" },
);

inventoryTransferInSchema.index({ StoreTo: 1, TransferInDate: 1 });
inventoryTransferInSchema.index({ TransferType: 1, TransferInDate: 1 });
inventoryTransferInSchema.index(
  { TransferOutRef: 1 },
  { unique: true, sparse: true },
);

export const InventoryTransferIn = mongoose.model(
  REFS.inventoryTransferIn,
  inventoryTransferInSchema,
);
