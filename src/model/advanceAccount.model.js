import mongoose from "mongoose";

const AdvanceAccountSchema = new mongoose.Schema(
  {
    empId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
      unique: true,
    },
    name: { type: String, required: true },
    account: { type: String, default: "" },
  },
  { timestamps: true, collection: "AdvanceAccount" },
);

const AdvanceAccountModal = mongoose.model(
  "AdvanceAccount",
  AdvanceAccountSchema,
);

export default AdvanceAccountModal;
