import { HTTP_STATUS } from "../constants/httpStatus.js";
import { AppError } from "../errors/AppError.js";
import { verifyToken } from "../utils/jwt.j";

export const authMiddleware = async (req, _, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer "))
    throw new AppError(HTTP_STATUS.UNAUTHORIZED, "Unauthorized");
  const token = authHeader.split(" ")[1];
  if (!token) throw new AppError(HTTP_STATUS.UNAUTHORIZED, "Unauthorized");
  const decoded = verifyToken(token);
  req.user = decoded;
  next();
};
