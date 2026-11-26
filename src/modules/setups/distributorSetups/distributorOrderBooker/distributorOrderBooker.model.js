import mongoose from "mongoose";
import { REFS } from "../../../../model/user.model.js";

const text = { type: String, trim: true };

const distributorOrderBookerSchema = new mongoose.Schema(
  {
    // backend se auto generate hota hai (01, 02 ...)
    code: { type: String, required: true, unique: true, trim: true },
    OrderBookerName: { ...text, required: true },
    Zsm: {
      type: mongoose.Schema.Types.ObjectId,
      ref: REFS.distributorZsm,
    },
    PhoneNumber: text,
    Cnic: text,
    Address: text,
    // optional + unique: sparse na ho to doosra khali ID duplicate error dega
    OrderBookerID: { ...text, unique: true, sparse: true },
    // bcrypt hash save hota hai, kabhi wapas nahi bheja jata
    OrderBookerPassword: { type: String, select: false },
    OtpUpdate: text,
    softDelete: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.OrderBookerPassword;
        return ret;
      },
    },
  },
);

export const DistributorOrderBooker = mongoose.model(
  REFS.distributorOrderBooker,
  distributorOrderBookerSchema,
);
