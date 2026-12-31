import { HTTP_STATUS } from "../../constants/httpStatus.js";
import { AppError } from "../../errors/AppError.js";
import { labels } from "../../labels/index.js";
import { generateRefreshToken, generateToken } from "../../utils/jwt.js";
import { loadUserAccess } from "../../utils/userAccess.js";
import { AuthRepository } from "./auth.repository.js";
import bcrypt from "bcryptjs";

const authRepository = new AuthRepository();

/** Fresh Roles + ChartOfAccounts for the authenticated user. */
export const accessService = async (userId) => loadUserAccess(userId);

export const changePasswordService = async (userId, data) => {
  const user = await authRepository.findById(userId);
  if (!user) throw new AppError(HTTP_STATUS.NOT_FOUND, labels.userNotFound);

  const hashedPassword = await bcrypt.hash(data.password, 10);
  await authRepository.updatePassword(userId, hashedPassword);
  return { updated: true };
};

export const loginService = async (data) => {
  const { firstname, password } = data;
  const user = await authRepository.findOne(firstname);
  if (!user) throw new AppError(HTTP_STATUS.NOT_FOUND, labels.userNotFound);
  const passwordMatch = await bcrypt.compare(password, user.password);
  if (!passwordMatch)
    throw new AppError(HTTP_STATUS.UNAUTHORIZED, labels.invalidPassword);
  let tokenPayload = {
    userId: user._id,
    email: user.email,
  };
  const accessToken = generateToken(tokenPayload);
  const refreshToken = generateRefreshToken(tokenPayload);
  await authRepository.createRefreshToken({
    token: refreshToken,
    userId: user.id,
  });

  const access = await loadUserAccess(user._id);
  const plain =
    typeof user.toObject === "function" ? user.toObject() : { ...user };
  delete plain.password;
  delete plain.refreshToken;
  delete plain.refreshTokenExpiresAt;

  return {
    accessToken,
    refreshToken,
    user: {
      ...plain,
      ...access,
      ChartOfAccounts: access.ChartOfAccounts,
      Roles: access.Roles,
    },
  };
};
