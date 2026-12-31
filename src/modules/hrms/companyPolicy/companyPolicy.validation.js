import { z } from "zod";
import { checkTaxSlabs } from "../../../utils/index.js";

// ---------- helpers ----------
const num = (label, { min = 0, max } = {}) => {
  let s = z.coerce
    .number({ message: `${label} must be a number` })
    .min(min, `${label} cannot be less than ${min}`);
  if (max !== undefined) s = s.max(max, `${label} cannot be more than ${max}`);
  return s;
};

const time = (label) =>
  z
    .string({ message: `${label} is required` })
    .regex(
      /^([01]\d|2[0-3]):[0-5]\d$/,
      `${label} must be in HH:mm format (e.g. 09:00)`,
    );

const bool = (label) =>
  z.boolean({ message: `${label} must be true or false` });

const emptyToNull = (v) => (v === "" || v === undefined ? null : v);

const WEEKDAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

// ---------- 1. Shift & Attendance ----------
export const shiftAttendanceSchema = z
  .object({
    shiftStart: time("Shift start"),
    shiftEnd: time("Shift end"),
    graceMinutes: num("Grace minutes", { max: 240 }).int(
      "Grace minutes must be a whole number",
    ),
    workingDaysPerWeek: num("Working days per week", { min: 1, max: 7 }).int(
      "Working days must be a whole number",
    ),
    weeklyOffDays: z
      .array(z.enum(WEEKDAYS, { message: "Invalid weekday" }))
      .max(7)
      .refine(
        (d) => new Set(d).size === d.length,
        "Weekly off days contain duplicates",
      ),
  })
  .strict()
  .superRefine((d, ctx) => {
    if (d.shiftStart === d.shiftEnd) {
      ctx.addIssue({
        code: "custom",
        path: ["shiftEnd"],
        message: "Shift end cannot be same as shift start",
      });
    }
    if (d.workingDaysPerWeek + d.weeklyOffDays.length > 7) {
      ctx.addIssue({
        code: "custom",
        path: ["workingDaysPerWeek"],
        message:
          "Working days and weekly off days cannot be more than 7 together",
      });
    }
  });

// ---------- 2. Overtime ----------
export const overtimeSchema = z
  .object({
    enabled: bool("Overtime enabled"),
    regularRateMultiplier: num("Regular rate multiplier", { min: 1, max: 5 }),
    holidayRateMultiplier: num("Holiday rate multiplier", { min: 1, max: 5 }),
    maxOTHoursOrDay: num("Max OT hours per day", { max: 24 }),
  })
  .strict()
  .superRefine((d, ctx) => {
    if (d.holidayRateMultiplier < d.regularRateMultiplier) {
      ctx.addIssue({
        code: "custom",
        path: ["holidayRateMultiplier"],
        message: "Holiday rate cannot be less than regular rate",
      });
    }
  });

// ---------- 3. Leave Policy ----------
export const leavePolicySchema = z
  .object({
    leaveBucket: z
      .object({
        casual: num("Casual leave", { max: 366 }),
        medical: num("Medical leave", { max: 366 }),
        annual: num("Annual leave", { max: 366 }),
      })
      .strict(),
    annualLeaveSettings: z
      .object({
        allowCarryForward: bool("Allow carry forward"),
        maxCarryForwardDays: num("Max carry forward days", { max: 366 }),
        freeLeavesPerMonth: num("Free leaves per month", { max: 31 }).int(
          "Free leaves per month must be a whole number",
        ),
      })
      .strict(),
  })
  .strict()
  .transform((d) => ({
    ...d,
    annualLeaveSettings: {
      ...d.annualLeaveSettings,
      // carry forward band ho to max days khud 0 ho jayein
      maxCarryForwardDays: d.annualLeaveSettings.allowCarryForward
        ? d.annualLeaveSettings.maxCarryForwardDays
        : 0,
    },
  }));

// ---------- 4. Salary Calculation ----------
export const salaryCalculationSchema = z
  .object({
    daysInMonth: z.enum(["calendar", "fixed30", "working"], {
      message: "Days in month must be calendar, fixed30 or working",
    }),
    unpaidLeaveDeduction: bool("Unpaid leave deduction"),
    absentDeduction: bool("Absent deduction"),
  })
  .strict();

// ---------- 5. Tax & Statutory ----------
const taxSlabItem = z
  .object({
    from: num("Slab 'from'"),
    to: z.preprocess(
      emptyToNull,
      z.coerce
        .number({ message: "Slab 'to' must be a number" })
        .min(0)
        .nullable(),
    ),
    percentage: num("Slab percentage", { max: 100 }),
  })
  .strict();

export const taxStatutorySchema = z
  .object({
    incomeTaxEnabled: bool("Income tax enabled"),
    taxSlab: z.array(taxSlabItem).default([]),
    eobi: z
      .object({
        employeeShare: num("EOBI employee share"), // Rs.
        employerShare: num("EOBI employer share"), // Rs.
      })
      .strict(),
    socialSecurityRate: num("Social security rate", { max: 100 }), // %
    ebf: z
      .object({
        employeeRate: num("EBF employee rate", { max: 100 }), // % of basic
        employerRate: num("EBF employer rate", { max: 100 }), // % of basic
      })
      .strict(),
  })
  .strict()
  .superRefine((d, ctx) => {
    if (!d.incomeTaxEnabled) return;
    const msg = checkTaxSlabs(d.taxSlab);
    if (msg) ctx.addIssue({ code: "custom", path: ["taxSlab"], message: msg });
  })
  .transform((d) => (d.incomeTaxEnabled ? d : { ...d, taxSlab: [] })); // tax band to slabs saaf

// ---------- 6. Payslip ----------
export const payslipSchema = z
  .object({
    companyName: z
      .string()
      .trim()
      .max(150, "Company name is too long")
      .optional(),
    logoUrl: z.string().trim().max(500, "Logo URL is too long").optional(),
    footerNote: z
      .string()
      .trim()
      .max(500, "Footer note is too long")
      .optional(),
    showLeaveBalance: bool("Show leave balance"),
  })
  .strict();

// ---------- Save Settings (har tab alag bhej sakta hai) ----------
export const updateCompanyPolicySchema = z
  .object({
    shiftAttendance: shiftAttendanceSchema.optional(),
    overtime: overtimeSchema.optional(),
    leavePolicy: leavePolicySchema.optional(),
    salaryCalculation: salaryCalculationSchema.optional(),
    taxStatutory: taxStatutorySchema.optional(),
    payslip: payslipSchema.optional(),
    _id: z.string().min(1, "Company policy ID is required!"),
  })
  .strict() // updatedBy jaisi extra fields reject
  .refine((d) => Object.keys(d).length > 0, {
    message: "At least one section is required",
  });
