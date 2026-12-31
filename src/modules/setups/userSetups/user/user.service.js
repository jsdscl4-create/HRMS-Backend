import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { cleanName } from "../../../../utils/index.js";
import { loadUserAccess } from "../../../../utils/userAccess.js";
import { UserRepository } from "./user.repository.js";

const userRepository = new UserRepository();

const idsOf = (values) =>
  Array.isArray(values) ? values.map((value) => String(value)).filter(Boolean) : [];

/** Persist submitted Roles as-is (no type-based force-all). */
const rolesForSave = (_userType, Roles) =>
  [...new Set(Array.isArray(Roles) ? Roles : [])];

const duplicateUserMessage = (error) => {
  if (error?.code !== 11000) return null;
  const keys = Object.keys(error.keyPattern || error.keyValue || {});
  if (keys.includes("firstname")) return labels.userFirstnameExists;
  if (keys.includes("email")) return labels.userEmailExists;
  return "Duplicate value.";
};

/** Active user cannot reuse a first name. A deleted user releases that name. */
const assertFirstnameAvailable = async (firstname, session, excludeId) => {
  const name = String(firstname ?? "").trim();
  if (!name) return;
  const existing = await userRepository.findByFirstname(name, session);
  if (!existing) return;
  if (excludeId && String(existing._id) === String(excludeId)) return;
  if (existing.softDelete === true) {
    await userRepository.releaseDeletedFirstname(
      existing._id,
      existing.firstname,
      session,
    );
    return;
  }
  throw new AppError(HTTP_STATUS.CONFLICT, labels.userFirstnameExists);
};

/** Attach permission labels + COA ids (same source as login /auth/access). */
const withRoles = async (user) => {
  if (!user) return user;
  const plain = typeof user.toObject === "function" ? user.toObject() : { ...user };
  const access = await loadUserAccess(plain._id);
  const { password: _password, ...safe } = plain;
  return {
    ...safe,
    Roles: access.Roles,
    permissions: access.Roles,
    ChartOfAccounts: access.ChartOfAccounts.length
      ? access.ChartOfAccounts
      : idsOf(plain.ChartOfAccounts),
    userType: access.userType || String(plain.userType || "").trim(),
    isSuperAdmin: access.isSuperAdmin,
    permissionsAssigned: access.permissionsAssigned,
  };
};

export const userRegisterService = async (data, userId) => {
  const { password, Roles = [], ...rest } = data;
  const hashedPassword = await bcrypt.hash(password, 10);
  const permissions = rolesForSave(rest.userType, Roles);
  const session = await mongoose.startSession();
  try {
    let newUser;
    await session.withTransaction(async () => {
      await assertFirstnameAvailable(cleanName(rest.firstname), session);
      const [user] = await userRepository.create(
        {
          ...rest,
          firstname: cleanName(rest.firstname),
          lastname: cleanName(rest.lastname) || undefined,
          password: hashedPassword,
          permissionsAssigned: permissions.length > 0,
          createdBy: userId,
          updatedBy: userId,
        },
        session,
      );
      if (permissions.length) {
        await userRepository.rolesCreate(
          {
            userId: user._id,
            permissions,
            createdBy: userId,
            updatedBy: userId,
          },
          session,
        );
      }
      newUser = user;
    });
    return newUser;
  } catch (error) {
    if (error instanceof AppError) throw error;
    const duplicate = duplicateUserMessage(error);
    if (duplicate) throw new AppError(HTTP_STATUS.CONFLICT, duplicate);
    throw error;
  } finally {
    session.endSession();
  }
};

export const updateUserService = async (data, userId) => {
  const { userId: _id, Roles, password, ...rest } = data;
  const record = await userRepository.findById(_id);
  if (!record) throw new AppError(HTTP_STATUS.NOT_FOUND, labels.userNotFound);

  if (rest.firstname !== undefined) rest.firstname = cleanName(rest.firstname);
  if (rest.lastname !== undefined)
    rest.lastname = cleanName(rest.lastname) || undefined;

  const nextType =
    rest.userType !== undefined ? rest.userType : record.userType;
  const permissions =
    Roles !== undefined ? rolesForSave(nextType, Roles) : null;
  const hashedPassword =
    password !== undefined && String(password).trim() !== ""
      ? await bcrypt.hash(String(password), 10)
      : null;

  const session = await mongoose.startSession();
  try {
    let updatedUser;
    await session.withTransaction(async () => {
      if (rest.firstname !== undefined) {
        await assertFirstnameAvailable(rest.firstname, session, _id);
      }
      updatedUser = await userRepository.updateById(
        _id,
        {
          ...rest,
          ...(hashedPassword ? { password: hashedPassword } : {}),
          ...(permissions
            ? {
                // Permissions live on Role-by-userId. Clear stale string labels
                // on users.Roles so loadUserAccess cannot re-add removed leaves.
                Roles: [],
                permissionsAssigned: permissions.length > 0,
              }
            : {}),
          updatedBy: userId,
        },
        session,
      );
      if (permissions) {
        await userRepository.rolesUpsert(
          {
            userId: _id,
            permissions,
            updatedBy: userId,
          },
          session,
        );
      }
    });
    return await withRoles(updatedUser);
  } catch (error) {
    if (error instanceof AppError) throw error;
    const duplicate = duplicateUserMessage(error);
    if (duplicate) throw new AppError(HTTP_STATUS.CONFLICT, duplicate);
    throw error;
  } finally {
    session.endSession();
  }
};

export const deleteUserService = async (data, userId) => {
  const { userId: _id } = data;
  const record = await userRepository.findById(_id);
  if (!record) throw new AppError(HTTP_STATUS.NOT_FOUND, labels.userNotFound);
  return await userRepository.deleteById(_id, userId);
};

export const getUsersService = async () => {
  return await userRepository.findAll();
};

export const getUserByIdService = async (_id) => {
  const user = await userRepository.findById(_id);
  if (!user) throw new AppError(HTTP_STATUS.NOT_FOUND, labels.userNotFound);
  return await withRoles(user);
};

export const getUserProfileService = async (userId) => {
  return await getUserByIdService(userId);
};
