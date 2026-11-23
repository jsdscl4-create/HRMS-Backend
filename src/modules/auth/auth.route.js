import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware.js";
import { authRateLimiter } from "../../middleware/rateLimiter.middleware.js";
import { validationPipe } from "../../middleware/validation.middleware.js";
import { loginSchema } from "./auth.validation.js";
import { accessController, loginController } from "./auth.controller.js";

const authRoutes = Router();

authRoutes.post(
  "/login",
  authRateLimiter,
  validationPipe(loginSchema),
  loginController,
);

authRoutes.get("/access", authMiddleware, accessController);

export default authRoutes;
