import mongoose from "mongoose";
import { REFS } from "./user.model.js";

const { ObjectId } = mongoose.Schema.Types;

const personalInfoSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true },
    fatherName: { type: String, trim: true },
    cnic: { type: String, trim: true },
    dateOfBirth: Date,
    gender: { type: String, enum: ["male", "female", "other"] },
    maritalStatus: {
      type: String,
      enum: ["single", "married", "divorced", "widowed"],
    },
    phone: { type: String, trim: true },
    email: { type: String, lowercase: true, trim: true },
    address: { type: String, trim: true },
  },
  { _id: false },
);

const additionalInfoSchema = new mongoose.Schema(
  {
    bloodGroup: String,
    nationality: String,
    qualification: String,
    notes: String,
  },
  { _id: false },
);

const bankAndEmergencySchema = new mongoose.Schema(
  {
    bankName: String,
    accountTitle: String,
    accountNumber: String,
    iban: String,
    emergencyContact: {
      name: String,
      relation: String,
      phone: String,
    },
  },
  { _id: false },
);

const employmentSchema = new mongoose.Schema(
  {
    departmentId: { type: ObjectId, ref: "Department", required: true },
    designationId: { type: ObjectId, ref: "Designation", required: true },
    // Business / Store (form me required *)
    storeId: { type: ObjectId, ref: "Store", required: true },
    joiningDate: { type: Date, required: true },
    employmentType: {
      type: String,
      enum: ["permanent", "contract", "probation", "intern"],
      default: "permanent",
    },
    // "Is Distributor?" checkbox
    isDistributor: { type: Boolean, default: false },
  },
  { _id: false },
);

const locationSchema = new mongoose.Schema(
  {
    religionId: { type: ObjectId, ref: "Religion" }, // religion-specific holidays
    // reporting hierarchy only. NOT used for leave approval (HR approves)
    reportsTo: { type: ObjectId, ref: "Employee", default: null },
    province: String,
    city: String,
  },
  { _id: false },
);

const salarySchema = new mongoose.Schema(
  {
    basicSalary: { type: Number, required: true, min: 0 },
    allowances: [
      new mongoose.Schema(
        {
          allowanceTypeId: {
            type: ObjectId,
            ref: "AllowanceType",
            required: true,
          },
          amount: { type: Number, min: 0 },
        },
        { _id: false },
      ),
    ],
    deductions: [
      new mongoose.Schema(
        {
          deductionTypeId: {
            type: ObjectId,
            ref: "DeductionType",
            required: true,
          },
          amount: { type: Number, min: 0 },
        },
        { _id: false },
      ),
    ],
  },
  { _id: false },
);

// Statutory Information (Salary & Benefits > Other Info tab)
const statutorySchema = new mongoose.Schema(
  {
    ntn: { type: String, trim: true }, // NTN number
    eobiNumber: { type: String, trim: true }, // EOBI Number
    socialSecurityNumber: { type: String, trim: true }, // Social Security No.
  },
  { _id: false },
);

export const PAY_TYPES = ["Bank Transfer", "Cash", "Cheque"];

// Other Info (PDL) (Salary & Benefits > Other Info tab)
const otherInfoSchema = new mongoose.Schema(
  {
    ebfDate: { type: Date, default: null }, // EBF Date
    sessiDate: { type: Date, default: null }, // SESSI Date
    payType: { type: String, enum: PAY_TYPES, default: "Bank Transfer" }, // Pay Type

    // checkboxes
    enrolledInProvidentFund: { type: Boolean, default: false },
    hasEBF: { type: Boolean, default: false },
    hasBadDebt: { type: Boolean, default: false },
    hasLoan: { type: Boolean, default: false },
    hasAdvance: { type: Boolean, default: false },
  },
  { _id: false },
);

// Opening leaves (HR har employee ke liye khud bharta hai)
const leaveQtySchema = new mongoose.Schema(
  {
    leaveTypeId: { type: ObjectId, ref: "LeaveType", required: true },
    days: { type: Number, default: 0, min: 0 },
  },
  { _id: false },
);

// Leave bucket ka ek type: CompanyPolicy.leavePolicy.leaveBucket se copy hota hai
const leaveBalanceSchema = new mongoose.Schema(
  {
    allocated: { type: Number, default: 0, min: 0 },
    used: { type: Number, default: 0, min: 0 },
    balance: { type: Number, default: 0 },
  },
  { _id: false },
);

const attendanceSetupSchema = new mongoose.Schema(
  {
    shiftStart: String,
    shiftEnd: String,
    graceMinutes: Number,
    overtimeEnabled: Boolean,
    weeklyOffDays: [String],
  },
  { _id: false },
);

const employeeSchema = new mongoose.Schema(
  {
    employeeCode: { type: String, required: true, unique: true, trim: true },
    personalInfo: { type: personalInfoSchema, required: true },
    additionalInfo: additionalInfoSchema,
    bankAndEmergency: bankAndEmergencySchema,
    employment: { type: employmentSchema, required: true },
    location: locationSchema,
    salary: { type: salarySchema, required: true },
    statutory: statutorySchema,
    otherInfo: { type: otherInfoSchema, default: () => ({}) },

    // copied from CompanyPolicy at creation (soft link, not a foreign key)
    leaveBucket: {
      casual: { type: leaveBalanceSchema, default: () => ({}) },
      medical: { type: leaveBalanceSchema, default: () => ({}) },
      annual: { type: leaveBalanceSchema, default: () => ({}) },
    },
    openingLeaves: [{ type: ObjectId, ref: "OpeningBalance" }],
    attendanceSetup: attendanceSetupSchema,

    isActive: { type: Boolean, default: true },
    createdBy: { type: ObjectId, ref: REFS.user },
    updatedBy: { type: ObjectId, ref: REFS.user },
  },
  { timestamps: true },
);

employeeSchema.index({ "employment.departmentId": 1 });
employeeSchema.index({ "employment.storeId": 1 });
employeeSchema.index({ "location.reportsTo": 1 });

export const Employee = mongoose.model("Employee", employeeSchema);
