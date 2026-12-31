import { z } from "zod";

// ---------- helpers ----------
// form khali field "" bhejta hai, usay "bheja hi nahi" samjho
const blank = (v) => (v === "" || v === null ? undefined : v);

const objectId = (label) =>
  z
    .string({ message: `${label} is required` })
    .regex(/^[a-fA-F0-9]{24}$/, `${label} is invalid`);

const optObjectId = (label) =>
  z.preprocess(
    (v) => (v === "" || v === null ? undefined : v),
    objectId(label).optional(),
  );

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
const idList = (label, { min = 0, max } = {}) => {
  let schema = z
    .array(objectId(label), { message: `${label} must be a list` })
    .min(min, `At least ${min} ${label} is required`)
    .refine((a) => new Set(a).size === a.length, `${label} has duplicates`);
  if (max != null) {
    schema = schema.max(max, `At most ${max} ${label} is allowed`);
  }
  return schema;
};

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

const USER_TYPE = {
  user: "User",
  kpo: "KPO",
};

/** Canonicalize legacy Kpo / numeric codes; leave Super Admin and others as-is. */
const normalizeUserType = (value) => {
  const raw = String(value ?? "").trim();
  if (!raw) return raw;
  const lower = raw.toLowerCase();
  if (raw === "1" || lower === "kpo") return USER_TYPE.kpo;
  if (raw === "2" || lower === "user") return USER_TYPE.user;
  return raw;
};

const userTypeSchema = z.preprocess(
  normalizeUserType,
  z
    .string({ message: "User type is required" })
    .trim()
    .min(1, "User type is required")
    .max(50, "User type is too long"),
);

const selectableUserTypes = new Set([USER_TYPE.user, USER_TYPE.kpo]);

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
  isDistributor: flag("Is distributor").optional(),
  selectRole: optStr("Role", 100),
  Roles: permissionList.optional(), // service me duplicate hata kar Role document me jati hain
  permissionsAssigned: flag("Permissions assigned").optional(),
  userType: userTypeSchema,

  // model me required: kam az kam ek select karna hoga
  Location: idList("Location", { min: 1 }),
  Store: idList("Store", { min: 1 }),
  Vendor: idList("Vendor").optional(), // khali list chalegi (model me bhi required hata dein)
  City: optObjectId("City"),
  Section: stringList("Section", { min: 0 }).optional().default([]),
  Subsection: stringList("Subsection").optional(),
  ChartOfAccounts: idList("Chart of accounts").optional().default([]),
  userCloseMonth: mixedList.optional(),
};

const applyUserTypeRules = (data, ctx, { enforceSelectable = false } = {}) => {
  const type = normalizeUserType(data.userType);
  if (!type) return;

  if (enforceSelectable && data.userType !== undefined) {
    if (!selectableUserTypes.has(type)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["userType"],
        message: "User type must be User or KPO",
      });
      return;
    }
  }

  if (Array.isArray(data.Store)) {
    if (type === USER_TYPE.kpo) {
      if (data.Store.length !== 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["Store"],
          message: "Exactly 1 Store is required for this user type",
        });
      }
    } else if (type === USER_TYPE.user && data.Store.length < 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["Store"],
        message: "At least 1 Store is required",
      });
    }
  }
};

// ---------- CREATE ----------
export const createUserSchema = z
  .object({
    ...userShape,
    password,
    Cpassword: z.string().optional(), // confirm password, agar frontend bheje
  })
  .strict() // refreshToken, createdBy, updatedBy, createDate jaisi fields reject
  .superRefine((data, ctx) =>
    applyUserTypeRules(data, ctx, { enforceSelectable: true }),
  )
  .refine((d) => d.Cpassword === undefined || d.Cpassword === d.password, {
    path: ["Cpassword"],
    message: "Passwords do not match",
  })
  .transform(({ Cpassword, ...rest }) => rest); // Cpassword aage nahi jata

// ---------- UPDATE (sab optional, jo field bheji wohi badlegi) ----------
export const updateUserSchema = z
  .object({
    ...userShape,
    // Keep ChartOfAccounts unchanged when the update body omits it.
    ChartOfAccounts: idList("Chart of accounts").optional(),
    // Admin reset from Edit User (optional)
    password: z
      .string({ message: "Password is required" })
      .min(3, "Password must be at least 3 characters")
      .optional(),
    Cpassword: z.string().optional(),
    // Allow clearing City when leaving ZSM
    City: z.preprocess(
      (v) => (v === "" ? null : v),
      z
        .union([objectId("City"), z.null()])
        .optional(),
    ),
  })
  .partial()
  .extend({ userId: objectId("User ID") })
  .strict()
  .superRefine((data, ctx) => {
    // Only enforce type rules when userType is present (or Store/City changed with type)
    if (data.userType !== undefined) {
      applyUserTypeRules(data, ctx, { enforceSelectable: true });
    } else if (Array.isArray(data.Store) && data.Store.length < 1) {
      // If Store sent without type, still require min 1 when present
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["Store"],
        message: "At least 1 Store is required",
      });
    }

    if (
      data.Cpassword !== undefined &&
      data.password !== undefined &&
      data.Cpassword !== data.password
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["Cpassword"],
        message: "Passwords do not match",
      });
    }
  })
  .refine((d) => Object.keys(d).length > 1, {
    message: "At least one field is required",
  })
  .transform(({ Cpassword, ...rest }) => rest);

export const deleteUserSchema = z.object({
  userId: objectId("User ID"),
});
