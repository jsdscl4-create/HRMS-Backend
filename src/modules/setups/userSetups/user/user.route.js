import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import { createUserSchema } from "./user.validation.js";
import { userRegisterController } from "./user.controller.js";

const userRoutes = Router();

userRoutes.post(
  "/register",
  authMiddleware,
  validationPipe(createUserSchema),
  userRegisterController,
);

export default userRoutes;
