import { z } from "zod";

// ---------- helpers ----------
// form khali field "" bhejta hai, usay "bheja hi nahi" samjho
const blank = (v) => (v === "" || v === null ? undefined : v);

const objectId = (label) =>
  z
    .string({ message: `${label} is required` })
    .regex(/^[a-fA-F0-9]{24}$/, `${label} is invalid`);

const optStr = (label, max) =>
  z.preprocess(
    blank,
    z
      .string({ message: `${label} must be text` })
      .trim()
      .max(max, `${label} is too long`)
      .optional(),
  );

const flag = (label) =>
  z.preprocess(
    (v) => (v === "true" ? true : v === "false" ? false : v),
    z.boolean({ message: `${label} must be true or false` }),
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
  z
    .string()
    .trim()
    .toLowerCase()
    .max(254, "Email is too long")
    .email("Email is invalid")
    .optional(),
);

// ObjectId ki list (duplicate allowed nahi). min = 1 matlab kam az kam ek zaroori
const idList = (label, { min = 0 } = {}) =>
  z
    .array(objectId(label), { message: `${label} must be a list` })
    .min(min, `At least ${min} ${label} is required`)
    .refine((a) => new Set(a).size === a.length, `${label} has duplicates`);

// Plain string ki list (ObjectId nahi). Duplicate allowed nahi.
const stringList = (label, { min = 0, max = 100 } = {}) =>
  z
    .array(
      z
        .string({ message: `${label} must be text` })
        .trim()
        .min(1, `${label} cannot be empty`)
        .max(max, `${label} is too long`),
      { message: `${label} must be a list` },
    )
    .min(min, `At least ${min} ${label} is required`)
    .refine((a) => new Set(a).size === a.length, `${label} has duplicates`);

// Mongoose me Mixed hai, shape pata nahi, is liye abhi loose rakha hai
const mixedList = z.array(z.unknown(), { message: "Must be a list" });

// Roles = permission naamon ki list ("Add Vendor", "List Store", ...)
const permissionList = z
  .array(
    z
      .string({ message: "Permission must be text" })
      .trim()
      .min(1, "Permission cannot be empty")
      .max(100, "Permission name is too long"),
    { message: "Roles must be a list" },
  )
  .max(500, "Too many permissions");

const password = z
  .string({ message: "Password is required" })
  .min(3, "Password must be at least 3 characters");

// ---------- user shape (create me required, update me .partial()) ----------
const userShape = {
  firstname: z
    .string({ message: "First name is required" })
    .trim()
    .min(1, "First name is required")
    .max(100, "First name is too long"),
  lastname: optStr("Last name", 100),
  phoneNumber: phone,
  email,
  isBoss: flag("Is boss").optional(),
  selectRole: optStr("Role", 100),
  Roles: permissionList.optional(), // service me duplicate hata kar Role document me jati hain
  permissionsAssigned: flag("Permissions assigned").optional(),
  userType: z
    .string({ message: "User type is required" })
    .trim()
    .min(1, "User type is required")
    .max(50, "User type is too long"),

  // model me required: kam az kam ek select karna hoga
  Location: idList("Location", { min: 1 }),
  Store: idList("Store", { min: 1 }),
  Vendor: idList("Vendor").optional(), // khali list chalegi (model me bhi required hata dein)
  Section: stringList("Section", { min: 1 }), // sirf strings ka array (ObjectId nahi)
  Subsection: stringList("Subsection").optional(),
  ChartOfAccounts: idList("Chart of accounts", { min: 1 }),
  userCloseMonth: mixedList.optional(),
};

// ---------- CREATE ----------
export const createUserSchema = z
  .object({
    ...userShape,
    password,
    Cpassword: z.string().optional(), // confirm password, agar frontend bheje
  })
  .strict() // refreshToken, createdBy, updatedBy, createDate jaisi fields reject
  .refine((d) => d.Cpassword === undefined || d.Cpassword === d.password, {
    path: ["Cpassword"],
    message: "Passwords do not match",
  })
  .transform(({ Cpassword, ...rest }) => rest); // Cpassword aage nahi jata

// ---------- UPDATE (sab optional, jo field bheji wohi badlegi) ----------
export const updateUserSchema = z
  .object(userShape)
  .partial()
  .extend({ userId: objectId("User ID") })
  .strict()
  .refine((d) => Object.keys(d).length > 1, {
    message: "At least one field is required",
  });
// password yahan jaan boojh kar nahi hai: change password alag endpoint se ho (hash + purana password check)

export const deleteUserSchema = z.object({
  userId: objectId("User ID"),
});