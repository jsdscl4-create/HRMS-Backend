import mongoose from "mongoose";
import {
  permissionIdToLabel,
  permissionLabelSet,
  permissionLeaves,
} from "../constants/permissionLeaves.constants.js";
import UserModel from "../model/user.model.js";
import { Role } from "../modules/setups/userSetups/user/userRole.model.js";
import { expandFeaturePermissions } from "./permissionFeatureExpand.js";

export const SUPER_ADMIN_USER_TYPE = "Super Admin User";
export const ADMIN_SELECT_ROLE = "Admin";

/** `users.selectRole` is either a role name or a `userroles` ObjectId. */
const resolveSelectRoleName = async (selectRole) => {
  const value = String(selectRole || "").trim();
  if (!value) return "";
  if (!/^[a-fA-F0-9]{24}$/.test(value) || !mongoose.connection?.db) return value;
  try {
    const role = await mongoose.connection.db.collection("userroles").findOne(
      { _id: new mongoose.Types.ObjectId(value) },
      { projection: { RoleName: 1, roleName: 1, name: 1 } },
    );
    return String(role?.RoleName || role?.roleName || role?.name || value).trim();
  } catch {
    return value;
  }
};

const idsOf = (values) =>
  (Array.isArray(values) ? values : [])
    .map((value) => String(value?._id ?? value ?? "").trim())
    .filter(Boolean);

const PERMISSION_ALIASES = {
  "Delete Sales": "Delete Sales Invoice",
  "Delete Sale Invoice": "Delete Sales Invoice",
};

/** Map tree id or label → canonical leaf label used by ApiPermissionMap. */
const canonicalPermission = (value) => {
  const text = String(value ?? "").trim();
  if (!text) return "";
  if (PERMISSION_ALIASES[text]) return PERMISSION_ALIASES[text];
  if (permissionLabelSet.has(text)) return text;
  if (permissionIdToLabel[text]) return permissionIdToLabel[text];
  return text;
};

/** Permission labels only. Skips ObjectId refs stored on legacy user.Roles. */
const permissionNames = (values) => {
  if (!Array.isArray(values)) return [];
  const names = [];
  const seen = new Set();
  for (const value of values) {
    if (value == null || typeof value === "object") continue;
    const text = String(value).trim();
    if (!text || /^[a-fA-F0-9]{24}$/.test(text)) continue;
    const label = canonicalPermission(text);
    if (!label || seen.has(label)) continue;
    seen.add(label);
    names.push(label);
  }
  return names;
};

/** Every permission-tree leaf label — Super Admin gets full access. */
const allPermissionLabels = () => {
  const names = [];
  const seen = new Set();
  for (const leaf of permissionLeaves) {
    const label = String(leaf?.label ?? "").trim();
    if (!label || seen.has(label)) continue;
    seen.add(label);
    names.push(label);
  }
  return names;
};

/**
 * Load permission + COA access context for an authenticated user.
 * Used by login response, GET /auth/access, and authMiddleware.
 */
export const loadUserAccess = async (userId) => {
  if (!userId || !mongoose.Types.ObjectId.isValid(String(userId))) {
    return {
      userType: "",
      permissions: [],
      Roles: [],
      ChartOfAccounts: [],
      Store: [],
      Location: [],
      Vendor: [],
      City: null,
      permissionsAssigned: false,
      isSuperAdmin: false,
      isBoss: false,
      isDistributor: false,
    };
  }

  const [user, role] = await Promise.all([
    UserModel.findById(userId)
      .select(
        "userType selectRole isBoss isDistributor ChartOfAccounts Store Location Vendor City permissionsAssigned softDelete Roles",
      )
      .lean(),
    Role.findOne({ userId }).select("permissions").lean(),
  ]);

  if (!user || user.softDelete === true) {
    return {
      userType: "",
      permissions: [],
      Roles: [],
      ChartOfAccounts: [],
      Store: [],
      Location: [],
      Vendor: [],
      City: null,
      permissionsAssigned: false,
      isSuperAdmin: false,
      isBoss: false,
      isDistributor: false,
    };
  }

  const userType = String(user.userType || "").trim();
  const selectRole = String(user.selectRole || "").trim();
  const roleName = await resolveSelectRoleName(selectRole);
  const isAdminRole =
    roleName === ADMIN_SELECT_ROLE || roleName === SUPER_ADMIN_USER_TYPE;
  const isSuperAdmin =
    userType === SUPER_ADMIN_USER_TYPE || isAdminRole;

  // Role document keyed by userId is the source of truth once it exists.
  // Do NOT union leftover string labels on users.Roles — that re-adds
  // permissions after User Edit removes them (update only wrote Role.permissions).
  const hasRoleDoc = Boolean(role);
  let fromRole = permissionNames(role?.permissions);

  // Legacy only: User.Roles held Role document ObjectIds (no Role-by-userId row).
  if (!hasRoleDoc && Array.isArray(user.Roles) && user.Roles.length) {
    const roleIds = user.Roles.map((value) =>
      String(value?._id ?? value ?? "").trim(),
    ).filter((id) => /^[a-fA-F0-9]{24}$/.test(id));
    if (roleIds.length) {
      const roleDocs = await Role.find({ _id: { $in: roleIds } })
        .select("permissions")
        .lean();
      fromRole = permissionNames(
        roleDocs.flatMap((doc) =>
          Array.isArray(doc?.permissions) ? doc.permissions : [],
        ),
      );
    } else {
      // Very old rows: permission strings only on user.Roles, no Role doc yet.
      fromRole = permissionNames(user.Roles);
    }
  }

  // Super Admin / Admin → every permission leaf (persisted + returned).
  // Normal users with a Role doc → Role.permissions only.
  const permissions = isSuperAdmin
    ? allPermissionLabels()
    : fromRole;

  // Keep Role document in sync so Admin Roles hold every route permission.
  if (isSuperAdmin) {
    const existing = new Set(fromRole);
    const missing = permissions.some((label) => !existing.has(label));
    if (missing || fromRole.length !== permissions.length) {
      Role.findOneAndUpdate(
        { userId: user._id },
        {
          $set: {
            userId: user._id,
            permissions,
            updatedBy: user._id,
          },
          $setOnInsert: { createdBy: user._id },
        },
        { upsert: true },
      ).catch(() => {});
    }
  }

  return {
    userType,
    permissions,
    Roles: permissions,
    ChartOfAccounts: idsOf(user.ChartOfAccounts),
    Store: idsOf(user.Store),
    Location: idsOf(user.Location),
    Vendor: idsOf(user.Vendor),
    City: user.City ? String(user.City) : null,
    permissionsAssigned: Boolean(user.permissionsAssigned) || isSuperAdmin,
    isSuperAdmin,
    isBoss: user.isBoss === true || String(userType).toLowerCase() === "boss",
    isDistributor: user.isDistributor === true,
  };
};

export const isSuperAdminUser = (userOrAccess) => {
  if (Boolean(userOrAccess?.isSuperAdmin)) return true;
  const userType = String(userOrAccess?.userType || "").trim();
  const selectRole = String(
    userOrAccess?.roleName || userOrAccess?.selectRole || "",
  ).trim();
  return (
    userType === SUPER_ADMIN_USER_TYPE ||
    selectRole === ADMIN_SELECT_ROLE ||
    selectRole === SUPER_ADMIN_USER_TYPE
  );
};

export const userHasPermission = (userOrAccess, ...keys) => {
  if (isSuperAdminUser(userOrAccess)) return true;
  const wanted = keys.map(String).filter(Boolean);
  if (!wanted.length) return false;
  const held = expandFeaturePermissions(
    userOrAccess?.permissions ?? userOrAccess?.Roles ?? [],
  );
  return wanted.some((key) => {
    const label = canonicalPermission(key);
    return held.has(key) || (label && held.has(label));
  });
};

/**
 * Report ChartOfAccounts scope.
 * isBoss = no filter (`null`, all accounts).
 * Assigned ids = only those accounts.
 * Empty assignment = no accounts (`[]`).
 */
export const reportAssignedAccountIds = (userOrAccess) => {
  if (!userOrAccess) return [];
  if (userOrAccess.isBoss === true) return null;
  return idsOf(userOrAccess.ChartOfAccounts);
};

export const isReportAccountAllowed = (accountId, userOrAccess) => {
  const allowed = reportAssignedAccountIds(userOrAccess);
  if (allowed == null) return true;
  return allowed.includes(String(accountId ?? "").trim());
};

const parentAccountId = (value) => String(value?._id ?? value ?? "").trim();

/**
 * Keep assigned report accounts.
 * `keepParents` retains Stage1/2/3 parents of assigned rows so grouped
 * reports can still label those parents. Dropdowns stay on assigned ids.
 */
export const filterReportChartAccounts = (
  accounts,
  userOrAccess,
  { keepParents = false } = {},
) => {
  const list = Array.isArray(accounts) ? accounts : [];
  const allowed = reportAssignedAccountIds(userOrAccess);
  if (allowed == null) return list;
  const set = new Set(allowed);
  const parentIds = new Set();
  if (keepParents) {
    for (const account of list) {
      if (!set.has(String(account?._id ?? account?.id ?? ""))) continue;
      for (const key of ["Stage1", "Stage2", "Stage3"]) {
        const id = parentAccountId(account?.[key]);
        if (id) parentIds.add(id);
      }
    }
  }
  return list.filter((account) => {
    const id = String(account?._id ?? account?.id ?? account?.accountId ?? "");
    return set.has(id) || parentIds.has(id);
  });
};

/**
 * Filter accounts by assigned ChartOfAccounts.
 * Super Admin / empty assignment = no filter (all accounts).
 * Creator always keeps accounts they added (even before assign-on-create).
 */
export const filterAccountsByAccess = (accounts, userOrAccess) => {
  if (isSuperAdminUser(userOrAccess)) {
    return Array.isArray(accounts) ? accounts : [];
  }
  const allowed = new Set(
    (userOrAccess?.ChartOfAccounts ?? []).map((id) => String(id)),
  );
  if (!allowed.size) return Array.isArray(accounts) ? accounts : [];
  const userId = String(
    userOrAccess?.userId ?? userOrAccess?._id ?? userOrAccess?.id ?? "",
  ).trim();
  return (Array.isArray(accounts) ? accounts : []).filter((account) => {
    const accountId = String(account?._id ?? account?.id ?? "");
    if (allowed.has(accountId)) return true;
    if (!userId) return false;
    const createdBy = String(
      account?.createdBy?._id ?? account?.createdBy ?? "",
    ).trim();
    return Boolean(createdBy) && createdBy === userId;
  });
};
