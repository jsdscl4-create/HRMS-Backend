import mongoose from "mongoose";
import UserModel from "../model/user.model.js";
import { Role } from "../modules/setups/userSetups/user/userRole.model.js";

export const SUPER_ADMIN_USER_TYPE = "Super Admin User";

const idsOf = (values) =>
  (Array.isArray(values) ? values : [])
    .map((value) => String(value?._id ?? value ?? "").trim())
    .filter(Boolean);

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
    };
  }

  const [user, role] = await Promise.all([
    UserModel.findById(userId)
      .select("userType ChartOfAccounts permissionsAssigned softDelete")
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
    };
  }

  const permissions = Array.isArray(role?.permissions)
    ? [...new Set(role.permissions.map(String))]
    : [];
  const userType = String(user.userType || "").trim();

  return {
    userType,
    permissions,
    Roles: permissions,
    ChartOfAccounts: idsOf(user.ChartOfAccounts),
    permissionsAssigned: Boolean(user.permissionsAssigned),
    isSuperAdmin: userType === SUPER_ADMIN_USER_TYPE,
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
    (userOrAccess?.permissions ?? userOrAccess?.Roles ?? []).map(String),
  );
  return wanted.some((key) => held.has(key));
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
