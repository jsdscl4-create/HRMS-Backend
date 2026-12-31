import mongoose from "mongoose";

const EmployeeAdvanceAccountSchema = new mongoose.Schema(
  {
    empId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      unique: true,
      sparse: true,
    },
    name: { type: String, required: true },
    account: { type: String, default: "" },
    AccountRef: { type: String, default: "" },
    Store: { type: String, default: "0" },
  },
  { timestamps: true, collection: "EmployeeAdvanceAccount" },
);

const EmployeeAdvanceAccountModal =
  mongoose.models.EmployeeAdvanceAccount ||
  mongoose.model("EmployeeAdvanceAccount", EmployeeAdvanceAccountSchema);

export default EmployeeAdvanceAccountModal;
