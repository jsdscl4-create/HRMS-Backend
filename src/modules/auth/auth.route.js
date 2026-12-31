import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware.js";
import { authRateLimiter } from "../../middleware/rateLimiter.middleware.js";
import { validationPipe } from "../../middleware/validation.middleware.js";
import { changePasswordSchema, loginSchema } from "./auth.validation.js";
import {
  accessController,
  changePasswordController,
  loginController,
} from "./auth.controller.js";

const authRoutes = Router();

authRoutes.post(
  "/login",
  authRateLimiter,
  validationPipe(loginSchema),
  loginController,
);

authRoutes.get("/access", authMiddleware, accessController);

authRoutes.post(
  "/change-password",
  authMiddleware,
  authRateLimiter,
  validationPipe(changePasswordSchema),
  changePasswordController,
);

export default authRoutes;
