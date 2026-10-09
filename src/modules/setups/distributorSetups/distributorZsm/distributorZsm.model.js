import mongoose from "mongoose";
import { REFS } from "../../../../model/user.model.js";

const text = { type: String, trim: true };

const distributorZsmSchema = new mongoose.Schema(
  {
    // backend se auto generate hota hai (01, 02 ...)
    code: { type: String, required: true, unique: true, trim: true },
    ZsmName: { ...text, required: true },
    Zone: {
      type: mongoose.Schema.Types.ObjectId,
      ref: REFS.zone,
      required: true,
    },
    PhoneNumber: text,
    Cnic: text,
    Address: text,
    // optional + unique: sparse na ho to doosra khali ID duplicate error dega
    ZsmID: { ...text, unique: true, sparse: true },
    // bcrypt hash save hota hai, kabhi wapas nahi bheja jata
    ZsmPassword: { type: String, select: false },
    OtpUpdate: text,
    softDelete: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.ZsmPassword;
        return ret;
      },
    },
  },
);

export const DistributorZsm = mongoose.model(
  REFS.distributorZsm,
  distributorZsmSchema,
);
