import { HTTP_STATUS } from "../constants/httpStatus.js";
import { AppError } from "../errors/AppError.js";
import { labels } from "../labels/index.js";
import { resolveApiPermissions } from "../constants/ApiPermissionMap.constants.js";
import { verifyToken } from "../utils/jwt.js";
import {
  isSuperAdminUser,
  loadUserAccess,
  userHasPermission,
} from "../utils/userAccess.js";
import { applyReportScope } from "../utils/reportScope.js";

export const authMiddleware = async (req, _res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !/^Bearer\s+/i.test(authHeader)) {
    throw new AppError(HTTP_STATUS.UNAUTHORIZED, "Authorization header missing");
  }

  const token = authHeader.split(" ")[1];
  if (!token || token === "undefined" || token === "null") {
    throw new AppError(HTTP_STATUS.UNAUTHORIZED, "Access token missing");
  }

  let payload;
  try {
    payload = verifyToken(token);
  } catch (err) {
    const msg =
      err.name === "TokenExpiredError"
        ? "Access token expired"
        : "Invalid access token";
    throw new AppError(HTTP_STATUS.UNAUTHORIZED, msg);
  }

  const access = await loadUserAccess(payload.userId);
  req.user = {
    ...payload,
    ...access,
  };

  const path = String(req.originalUrl || req.url || "")
    .split("?")[0]
    .replace(/\/+$/, "");

  // Phone order-booker JWTs are valid but often have no User collection row.
  const isOrderBooker = Boolean(
    payload.OrderBookerID || payload.OrderBookerName || payload.code,
  );
  const orderBookerPost =
    req.method === "POST" &&
    (path === "/api/Attandance" || path === "/api/distributor/attandance");
  const orderBookerGet =
    req.method === "GET" &&
    (path === "/api/Attandance/today" ||
      path === "/api/distributor/attandance/today");
  if (isOrderBooker && (orderBookerPost || orderBookerGet)) {
    req.user.isOrderBooker = true;
    return next();
  }

  if (!isSuperAdminUser(req.user)) {
    const needed = resolveApiPermissions(path, req.method);
    if (needed?.length && !userHasPermission(req.user, ...needed)) {
      throw new AppError(HTTP_STATUS.FORBIDDEN, labels.accessDenied);
    }
  }

  applyReportScope(req);
  next();
};
