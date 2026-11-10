import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { cleanName } from "../../../../utils/index.js";
import { UserRepository } from "./user.repository.js";

const userRepository = new UserRepository();

const idsOf = (values) =>
  Array.isArray(values) ? values.map((value) => String(value)).filter(Boolean) : [];

const SUPER_ADMIN_USER_TYPE = "Super Admin User";

// user ke saath uski permissions aur chart of accounts ids bhi bhejo
const withRoles = async (user) => {
  if (!user) return user;
  const plain = typeof user.toObject === "function" ? user.toObject() : user;
  const role = await userRepository.findRoleByUserId(plain._id);
  const Roles = role?.permissions ?? [];
  const userType = String(plain.userType || "").trim();
  return {
    ...plain,
    Roles,
    permissions: Roles,
    ChartOfAccounts: idsOf(plain.ChartOfAccounts),
    userType,
    isSuperAdmin: userType === SUPER_ADMIN_USER_TYPE,
  };
};

export const userRegisterService = async (data, userId) => {
  const { password, Roles = [], ...rest } = data;
  const hashedPassword = await bcrypt.hash(password, 10);
  const session = await mongoose.startSession();
  try {
    let newUser;
    await session.withTransaction(async () => {
      const [user] = await userRepository.create(
        {
          ...rest,
          firstname: cleanName(rest.firstname),
          lastname: cleanName(rest.lastname) || undefined,
          password: hashedPassword,
          createdBy: userId,
          updatedBy: userId,
        },
        session,
      );
      if (Roles.length) {
        await userRepository.rolesCreate(
          {
            userId: user._id,
            permissions: [...new Set(Roles)],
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
    throw new AppError(
      HTTP_STATUS.CONFLICT,
      error.message || error.errors?.[0]?.message || "Duplicate value.",
    );
  } finally {
    session.endSession();
  }
};

export const updateUserService = async (data, userId) => {
  const { userId: _id, Roles, ...rest } = data;
  const record = await userRepository.findById(_id);
  if (!record) throw new AppError(HTTP_STATUS.NOT_FOUND, labels.userNotFound);

  if (rest.firstname !== undefined) rest.firstname = cleanName(rest.firstname);
  if (rest.lastname !== undefined)
    rest.lastname = cleanName(rest.lastname) || undefined;

  const session = await mongoose.startSession();
  try {
    let updatedUser;
    await session.withTransaction(async () => {
      updatedUser = await userRepository.updateById(
        _id,
        { ...rest, updatedBy: userId },
        session,
      );
      if (Roles !== undefined) {
        await userRepository.rolesUpsert(
          {
            userId: _id,
            permissions: [...new Set(Roles)],
            updatedBy: userId,
          },
          session,
        );
      }
    });
    return await withRoles(updatedUser);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(
      HTTP_STATUS.CONFLICT,
      error.message || error.errors?.[0]?.message || "Duplicate value.",
    );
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
