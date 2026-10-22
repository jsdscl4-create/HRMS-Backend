import { z } from "zod";

// ---------- helpers ----------
// form khali field "" bhejta hai, usay "bheja hi nahi" samjho
const blank = (v) => (v === "" || v === null ? undefined : v);

const objectId = (label) =>
  z
    .string({ message: `${label} is required` })
    .regex(/^[a-fA-F0-9]{24}$/, `${label} is invalid`);

const optObjectId = (label) => z.preprocess(blank, objectId(label).optional());

const optStr = (label, max) =>
  z.preprocess(
    blank,
    z
      .string({ message: `${label} must be text` })
      .trim()
      .max(max, `${label} is too long`)
      .optional(),
  );

const date = (label) =>
  z.coerce.date({ message: `${label} is not a valid date` });

const optDate = (label) =>
  z.preprocess((v) => (v === "" ? null : v), date(label).nullable().optional());

const reqNum = (label, { min = 0, max } = {}) => {
  let s = z.coerce
    .number({ message: `${label} must be a number` })
    .min(min, `${label} cannot be less than ${min}`);
  if (max !== undefined) s = s.max(max, `${label} cannot be more than ${max}`);
  return z.preprocess((v) => (v === "" ? undefined : v), s);
};

const flag = (label) =>
  z.preprocess(
    (v) => (v === "true" ? true : v === "false" ? false : v),
    z.boolean({ message: `${label} must be true or false` }),
  );

const optEnum = (values, label) =>
  z.preprocess(
    blank,
    z.enum(values, { message: `${label} is invalid` }).optional(),
  );

const time = (label) =>
  z.preprocess(
    blank,
    z
      .string()
      .regex(
        /^([01]\d|2[0-3]):[0-5]\d$/,
        `${label} must be in HH:mm format (e.g. 09:00)`,
      )
      .optional(),
  );

const normalizePhone = (v) => {
  if (v === "" || v === null || v === undefined) return undefined;
  let digits = String(v).replace(/\D/g, "");
  if (!digits) return undefined;
  if (digits.startsWith("92") && digits.length >= 12) {
    digits = `0${digits.slice(2)}`;
  } else if (!digits.startsWith("0")) {
    digits = `0${digits}`;
  }
  return digits.slice(0, 20);
};

const phone = z.preprocess(
  normalizePhone,
  z.string().regex(/^\d{7,20}$/, "Phone number is invalid").optional(),
);

const email = z.preprocess(
  blank,
  z.string().trim().toLowerCase().email("Email is invalid").optional(),
);

// 13 digits, dashes ho ya na ho, save hamesha 42101-1234567-1 shakal me
const cnic = z.preprocess(
  blank,
  z
    .string()
    .trim()
    .regex(
      /^\d{5}-?\d{7}-?\d$/,
      "CNIC must be 13 digits (e.g. 42101-1234567-1)",
    )
    .transform((v) =>
      v.replace(/\D/g, "").replace(/^(\d{5})(\d{7})(\d)$/, "$1-$2-$3"),
    )
    .optional(),
);

// Pakistani IBAN: PK + 2 digits + 4 letters + 16 digits (spaces hata kar capital)
const iban = z.preprocess(
  (v) =>
    v === "" || v === null
      ? undefined
      : typeof v === "string"
        ? v.replace(/\s/g, "").toUpperCase()
        : v,
  z
    .string()
    .regex(
      /^PK\d{2}[A-Z]{4}\d{16}$/,
      "IBAN is invalid (e.g. PK36HABB0000001234567890)",
    )
    .optional(),
);

// ---------- allowed values ----------
const GENDERS = ["male", "female", "other"];
const MARITAL = ["single", "married", "divorced", "widowed"];
const EMP_TYPES = ["permanent", "contract", "probation", "intern"];
const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const PAY_TYPES = ["Bank Transfer", "Cash", "Cheque"]; // Mongoose wali list se match karein
const WEEKDAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

// ---------- section shapes (create me required, update me .partial()) ----------
const personalInfoShape = {
  fullName: z
    .string({ message: "Full name is required" })
    .trim()
    .min(1, "Full name is required")
    .max(150, "Full name is too long"),
  fatherName: optStr("Father name", 150),
  cnic,
  dateOfBirth: z.preprocess(
    blank,
    date("Date of birth")
      .refine((d) => d <= new Date(), "Date of birth cannot be in the future")
      .optional(),
  ),
  gender: optEnum(GENDERS, "Gender"),
  maritalStatus: optEnum(MARITAL, "Marital status"),
  phone,
  email,
  address: optStr("Address", 300),
};

const additionalInfoShape = {
  bloodGroup: optEnum(BLOOD_GROUPS, "Blood group"),
  nationality: optStr("Nationality", 60),
  qualification: optStr("Qualification", 150),
  notes: optStr("Notes", 500),
};

const emergencyContactSchema = z
  .object({
    name: optStr("Emergency contact name", 100),
    relation: optStr("Relation", 60),
    phone,
  })
  .strict();

const bankAndEmergencyShape = {
  bankName: optStr("Bank name", 100),
  accountTitle: optStr("Account title", 150),
  accountNumber: optStr("Account number", 34),
  iban,
  emergencyContact: emergencyContactSchema.optional(),
};

const employmentShape = {
  departmentId: objectId("Department"),
  designationId: objectId("Designation"),
  storeId: objectId("Business / Store"), // required
  joiningDate: date("Joining date"),
  employmentType: optEnum(EMP_TYPES, "Employment type"),
  isDistributor: flag("Is distributor").optional(),
};

const locationShape = {
  religionId: optObjectId("Religion"),
  // null = top employee (kisi ko report nahi karta)
  reportsTo: z.preprocess(
    (v) => (v === "" ? null : v),
    objectId("Reports to").nullable().optional(),
  ),
  province: optStr("Province", 60),
  city: optStr("City", 60),
};

const allowanceLine = z
  .object({
    allowanceTypeId: objectId("Allowance type"),
    amount: reqNum("Allowance amount").optional(),
  })
  .strict();

const deductionLine = z
  .object({
    deductionTypeId: objectId("Deduction type"),
    amount: reqNum("Deduction amount").optional(),
  })
  .strict();

const salaryShape = {
  basicSalary: reqNum("Basic salary"),
  allowances: z.array(allowanceLine).optional(),
  deductions: z.array(deductionLine).optional(),
};

const statutoryShape = {
  ntn: optStr("NTN", 30),
  eobiNumber: optStr("EOBI number", 30),
  socialSecurityNumber: optStr("Social security number", 30),
};

const otherInfoShape = {
  ebfDate: optDate("EBF date"),
  sessiDate: optDate("SESSI date"),
  payType: optEnum(PAY_TYPES, "Pay type"),
  enrolledInProvidentFund: flag("Enrolled in provident fund"),
  hasEBF: flag("EBF"),
  hasBadDebt: flag("Bad debt"),
  hasLoan: flag("Loan"),
  hasAdvance: flag("Advance"),
};

const openingLeaveLine = z
  .object({
    leaveTypeId: objectId("Leave type"),
    days: reqNum("Opening leave days", { max: 366 }),
  })
  .strict();

const attendanceSetupShape = {
  shiftStart: time("Shift start"),
  shiftEnd: time("Shift end"),
  graceMinutes: reqNum("Grace minutes", { max: 240 }).optional(),
  overtimeEnabled: flag("Overtime enabled").optional(),
  weeklyOffDays: z
    .array(z.enum(WEEKDAYS, { message: "Invalid weekday" }))
    .max(7)
    .refine(
      (d) => new Set(d).size === d.length,
      "Weekly off days contain duplicates",
    )
    .optional(),
};

// create par leave bucket me sirf allocated aata hai, used / balance system banata hai
const bucketIn = z
  .object({ allocated: reqNum("Allocated leaves", { max: 366 }) })
  .strict();
const leaveBucketIn = z
  .object({
    casual: bucketIn.optional(),
    medical: bucketIn.optional(),
    annual: bucketIn.optional(),
  })
  .strict();

// ---------- shared checks ----------
const hasDup = (list = [], key) =>
  new Set(list.map((i) => String(i[key]))).size !== list.length;

const dupChecks = (d, ctx) => {
  if (hasDup(d.salary?.allowances, "allowanceTypeId")) {
    ctx.addIssue({
      code: "custom",
      path: ["salary", "allowances"],
      message: "Same allowance is added more than once",
    });
  }
  if (hasDup(d.salary?.deductions, "deductionTypeId")) {
    ctx.addIssue({
      code: "custom",
      path: ["salary", "deductions"],
      message: "Same deduction is added more than once",
    });
  }
  if (hasDup(d.openingLeaves, "leaveTypeId")) {
    ctx.addIssue({
      code: "custom",
      path: ["openingLeaves"],
      message: "Same leave type is added more than once",
    });
  }
};

const withBalances = (d) => {
  if (!d.leaveBucket) return d;
  const toBalance = (b) => ({
    allocated: b.allocated,
    used: 0,
    balance: b.allocated,
  });
  const leaveBucket = {};
  for (const key of ["casual", "medical", "annual"]) {
    if (d.leaveBucket[key]) leaveBucket[key] = toBalance(d.leaveBucket[key]);
  }
  return { ...d, leaveBucket };
};

// ---------- CREATE ----------
export const createEmployeeSchema = z
  .object({
    employeeCode: optStr("Employee code", 20), // na bheja to service khud banaye
    personalInfo: z.object(personalInfoShape).strict(),
    additionalInfo: z.object(additionalInfoShape).strict().optional(),
    bankAndEmergency: z.object(bankAndEmergencyShape).strict().optional(),
    employment: z.object(employmentShape).strict(),
    location: z.object(locationShape).strict().optional(),
    salary: z.object(salaryShape).strict(),
    statutory: z.object(statutoryShape).strict().optional(),
    otherInfo: z.object(otherInfoShape).partial().strict().optional(),
    openingLeaves: z.array(openingLeaveLine).optional(),
    leaveBucket: leaveBucketIn.optional(), // na bheja to policy se copy hoga
    attendanceSetup: z.object(attendanceSetupShape).strict().optional(), // na bheja to policy se copy hoga
  })
  .strict() // createdBy, updatedBy, isActive jaisi extra fields reject
  .superRefine(dupChecks)
  .transform(withBalances);

// ---------- UPDATE (sab optional, jis section ki jo field bheji wohi badlegi) ----------
export const updateEmployeeSchema = z
  .object({
    personalInfo: z.object(personalInfoShape).partial().strict().optional(),
    additionalInfo: z.object(additionalInfoShape).partial().strict().optional(),
    bankAndEmergency: z
      .object(bankAndEmergencyShape)
      .partial()
      .strict()
      .optional(),
    employment: z.object(employmentShape).partial().strict().optional(),
    location: z.object(locationShape).partial().strict().optional(),
    salary: z.object(salaryShape).partial().strict().optional(),
    statutory: z.object(statutoryShape).partial().strict().optional(),
    otherInfo: z.object(otherInfoShape).partial().strict().optional(),
    openingLeaves: z.array(openingLeaveLine).optional(),
    attendanceSetup: z.object(attendanceSetupShape).strict().optional(),
    isActive: flag("Active").optional(),
    // employeeCode aur leaveBucket jaan boojh kar nahi hain: code badalta nahi,
    // aur balance sirf approve / cancel / adjustment se badalta hai
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0, {
    message: "At least one field is required",
  })
  .superRefine(dupChecks);

export const deleteEmployeeSchema = z.object({
  employeeId: z.string().min(1, "Employee ID is required!"),
});
