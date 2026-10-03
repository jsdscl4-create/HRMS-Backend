import { Router } from "express";
import { authRateLimiter } from "../../middleware/rateLimiter.middleware.js";
import { validationPipe } from "../../middleware/validation.middleware.js";
import { loginSchema } from "./auth.validation.js";
import { loginController } from "./auth.controller.js";

const authRoutes = Router();

authRoutes.post(
  "/login",
  authRateLimiter,
  validationPipe(loginSchema),
  loginController,
);

export default authRoutes;
