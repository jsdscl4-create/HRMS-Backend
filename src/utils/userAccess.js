import mongoose from "mongoose";
import {
  permissionIdToLabel,
  permissionLabelSet,
} from "../constants/permissionLeaves.constants.js";
import UserModel from "../model/user.model.js";
import { Role } from "../modules/setups/userSetups/user/userRole.model.js";

export const SUPER_ADMIN_USER_TYPE = "Super Admin User";

const idsOf = (values) =>
  (Array.isArray(values) ? values : [])
    .map((value) => String(value?._id ?? value ?? "").trim())
    .filter(Boolean);

/** Map tree id or label → canonical leaf label used by ApiPermissionMap. */
const canonicalPermission = (value) => {
  const text = String(value ?? "").trim();
  if (!text) return "";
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

/**
 * Load permission + COA access context for an authenticated user.
 * Used by login response and authMiddleware.
 */
export const loadUserAccess = async (userId) => {
  if (!userId || !mongoose.Types.ObjectId.isValid(String(userId))) {
    return {
      userType: "",
      permissions: [],
      Roles: [],
      ChartOfAccounts: [],
      permissionsAssigned: false,
      isSuperAdmin: false,
      isBoss: false,
    };
  }

  const [user, role] = await Promise.all([
    UserModel.findById(userId)
      .select("userType isBoss ChartOfAccounts permissionsAssigned softDelete Roles")
      .lean(),
    Role.findOne({ userId }).select("permissions").lean(),
  ]);

  if (!user || user.softDelete === true) {
    return {
      userType: "",
      permissions: [],
      Roles: [],
      ChartOfAccounts: [],
      permissionsAssigned: false,
      isSuperAdmin: false,
      isBoss: false,
    };
  }

  const fromRole = permissionNames(role?.permissions);
  // Older users keep permission labels on users.Roles, not in the roles collection.
  const permissions = fromRole.length ? fromRole : permissionNames(user.Roles);
  const userType = String(user.userType || "").trim();

  return {
    userType,
    permissions,
    Roles: permissions,
    ChartOfAccounts: idsOf(user.ChartOfAccounts),
    permissionsAssigned: Boolean(user.permissionsAssigned),
    isSuperAdmin: userType === SUPER_ADMIN_USER_TYPE,
    isBoss: user.isBoss === true || String(userType).toLowerCase() === "boss",
  };
};

export const isSuperAdminUser = (userOrAccess) =>
  Boolean(userOrAccess?.isSuperAdmin) ||
  String(userOrAccess?.userType || "").trim() === SUPER_ADMIN_USER_TYPE;

export const userHasPermission = (userOrAccess, ...keys) => {
  if (isSuperAdminUser(userOrAccess)) return true;
  const wanted = keys.map(String).filter(Boolean);
  if (!wanted.length) return false;
  const held = new Set(
    permissionNames(userOrAccess?.permissions ?? userOrAccess?.Roles ?? []),
  );
  return wanted.some((key) => {
    const label = canonicalPermission(key);
    return held.has(key) || (label && held.has(label));
  });
};

export const filterAccountsByAccess = (accounts, userOrAccess) => {
  if (isSuperAdminUser(userOrAccess)) return accounts;
  const allowed = new Set(
    (userOrAccess?.ChartOfAccounts ?? []).map((id) => String(id)),
  );
  if (!allowed.size) return [];
  return (Array.isArray(accounts) ? accounts : []).filter((account) =>
    allowed.has(String(account?._id ?? account?.id ?? "")),
  );
};
