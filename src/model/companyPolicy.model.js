import mongoose from "mongoose";
import { entitlement } from "../utils/index.js";
import { REFS } from "./user.model.js";

const taxSlabSchema = new mongoose.Schema(
  {
    from: { type: Number, required: true, min: 0 },
    to: { type: Number, default: null, min: 0 }, // null = upar koi hadd nahi (sirf aakhri slab)
    percentage: { type: Number, required: true, min: 0, max: 100 },
  },
  { _id: false },
);

const companyPolicySchema = new mongoose.Schema(
  {
    // Shift and attendance
    shiftAttendance: {
      shiftStart: { type: String, default: "09:00" },
      shiftEnd: { type: String, default: "18:00" },
      graceMinutes: { type: Number, default: 15 },
      workingDaysPerWeek: { type: Number, default: 6 },
      weeklyOffDays: { type: [String], default: ["Sunday"] },
    },
    // Overtime
    overtime: {
      enabled: { type: Boolean, default: false },
      regularRateMultiplier: { type: Number, default: 1.5 },
      holidayRateMultiplier: { type: Number, default: 2 },
      maxOTHoursOrDay: { type: Number, default: 4 },
    },
    // Leave policy (copied into every new employee: leaveBucket / openingLeaves)
    leavePolicy: {
      leaveBucket: {
        casual: entitlement(12), // Casual Leave (Days/Year)
        medical: entitlement(10), // Medical Leave (Days/Year)
        annual: entitlement(14), // Annual Leave (Days/Year)
      },
      // Annual Leave Settings
      annualLeaveSettings: {
        allowCarryForward: { type: Boolean, default: true },
        maxCarryForwardDays: { type: Number, default: 14, min: 0, max: 366 },
        freeLeavesPerMonth: { type: Number, default: 1, min: 0, max: 31 }, // salary deduction nahi hoti
      },
    },
    // Salary calculation
    salaryCalculation: {
      daysInMonth: {
        type: String,
        enum: ["calendar", "fixed30", "working"],
        default: "fixed30",
      },
      unpaidLeaveDeduction: { type: Boolean, default: true },
      absentDeduction: { type: Boolean, default: true },
    },
    // Tax and statutory
    taxStatutory: {
      // Income Tax
      incomeTaxEnabled: { type: Boolean, default: false },
      taxSlab: { type: [taxSlabSchema], default: [] },
      // Social Security & EOBI
      eobi: {
        employeeShare: { type: Number, default: 0, min: 0 }, // Rs.
        employerShare: { type: Number, default: 0, min: 0 }, // Rs.
      },
      socialSecurityRate: { type: Number, default: 0, min: 0, max: 100 }, // %
      // EBF (Employee Benevolent Fund), % of basic salary
      ebf: {
        employeeRate: { type: Number, default: 0, min: 0, max: 100 }, // basic salary se katta hai
        employerRate: { type: Number, default: 0, min: 0, max: 100 }, // company ka hissa
      },
    },
    // Payslip
    payslip: {
      companyName: String,
      logoUrl: String,
      footerNote: String,
      showLeaveBalance: { type: Boolean, default: true },
    },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true },
);
export const CompanyPolicy = mongoose.model(
  "CompanyPolicy",
  companyPolicySchema,
);

companyPolicySchema.pre("validate", function () {
  const tax = this.taxStatutory;
  if (!tax) return;

  if (!tax.incomeTaxEnabled) {
    tax.taxSlab = []; // tax band hai to slabs saaf
    return;
  }

  const slabs = tax.taxSlab.map((s) => ({
    from: s.from,
    to: s.to,
    percentage: s.percentage,
  }));
  const msg = checkTaxSlabs(slabs);
  if (msg) this.invalidate("taxStatutory.taxSlab", msg);
});
