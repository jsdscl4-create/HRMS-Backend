import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import {
  createUserSchema,
  deleteUserSchema,
  updateUserSchema,
} from "./user.validation.js";
import {
  deleteUserController,
  getUserByIdController,
  getUserProfileController,
  getUsersController,
  updateUserController,
  userRegisterController,
} from "./user.controller.js";

const userRoutes = Router();

userRoutes.post(
  "/register",
  authMiddleware,
  validationPipe(createUserSchema),
  userRegisterController,
);

userRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateUserSchema),
  updateUserController,
);

userRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deleteUserSchema),
  deleteUserController,
);

userRoutes.get("/list", authMiddleware, getUsersController);
userRoutes.get("/profile", authMiddleware, getUserProfileController);
userRoutes.get("/:userId", authMiddleware, getUserByIdController);

export default userRoutes;
