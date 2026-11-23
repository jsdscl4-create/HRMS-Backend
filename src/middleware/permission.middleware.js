import { HTTP_STATUS } from "../constants/httpStatus.js";
import { AppError } from "../errors/AppError.js";
import { labels } from "../labels/index.js";
import {
  isSuperAdminUser,
  userHasPermission,
} from "../utils/userAccess.js";

/** Require at least one of the given permission labels (Super Admin bypasses). */
export const requirePermission =
  (...permissionKeys) =>
  (req, _res, next) => {
    if (isSuperAdminUser(req.user)) return next();
    if (userHasPermission(req.user, ...permissionKeys)) return next();
    throw new AppError(HTTP_STATUS.FORBIDDEN, labels.accessDenied);
  };
