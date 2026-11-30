import mongoose from "mongoose";
import { REFS } from "../../../model/user.model.js";

const { ObjectId } = mongoose.Schema.Types;

const employeeLineSchema = new mongoose.Schema(
  {
    empId: { type: ObjectId, ref: "Employee", required: true },
    ebfEmpAccountId: { type: ObjectId, ref: "EmployeeEBFAccount", default: null },
    employeeCode: { type: String, trim: true, default: "" },
    employeeName: { type: String, trim: true, default: "" },
    designation: { type: String, trim: true, default: "" },
    ebfBalance: { type: Number, default: 0 },
    loanBalance: { type: Number, default: 0 },
    netEbf: { type: Number, default: 0 },
    profit: { type: Number, default: 0 },
  },
  { _id: false },
);

const ebfProfitDistributeSchema = new mongoose.Schema(
  {
    month: { type: String, required: true, trim: true }, // YYYY-MM
    profitAmount: { type: Number, required: true, default: 0 },
    employees: { type: [employeeLineSchema], default: [] },
    /** Month-end JV created for this distribution (one per month). */
    voucher: { type: ObjectId, ref: "Voucher", default: null },
    softDelete: { type: Boolean, default: false },
    createdBy: { type: ObjectId, ref: REFS.user },
  },
  { timestamps: true, collection: "EBFProfitDistribute" },
);

ebfProfitDistributeSchema.index({ month: 1 }, { unique: true });

const EbfProfitDistribute =
  mongoose.models.EBFProfitDistribute ||
  mongoose.model("EBFProfitDistribute", ebfProfitDistributeSchema);

export default EbfProfitDistribute;
