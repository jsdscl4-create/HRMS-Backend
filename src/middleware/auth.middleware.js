import { HTTP_STATUS } from "../constants/httpStatus.js";
import { AppError } from "../errors/AppError.js";
import { verifyToken } from "../utils/jwt.js";

export const authMiddleware = async (req, _res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !/^Bearer\s+/i.test(authHeader)) {
    throw new AppError(HTTP_STATUS.UNAUTHORIZED, "Authorization header missing");
  }

  const token = authHeader.split(" ")[1];
  if (!token || token === "undefined" || token === "null") {
    throw new AppError(HTTP_STATUS.UNAUTHORIZED, "Access token missing");
  }

  try {
    req.user = verifyToken(token);
  } catch (err) {
    const msg = err.name === "TokenExpiredError" ? "Access token expired" : "Invalid access token";
    throw new AppError(HTTP_STATUS.UNAUTHORIZED, msg);
  }

  next();
};