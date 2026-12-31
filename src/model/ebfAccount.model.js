import mongoose from "mongoose";

const EBFAccountSchema = new mongoose.Schema(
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
  { timestamps: true, collection: "EBFAccount" },
);

const EBFAccountModal = mongoose.model("EBFAccount", EBFAccountSchema);

export default EBFAccountModal;
