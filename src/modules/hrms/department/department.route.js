import { Router } from "express";
import { validationPipe } from "../../../middleware/validation.middleware.js";
import {
  createDepartmentSchema,
  deleteDepartmentSchema,
  updateDepartmentSchema,
} from "./department.validation.js";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import {
  createDepartmentController,
  deleteDepartmentController,
  departmentByIdController,
  departmentListController,
  departmentNameIdController,
  updateDepartmentController,
} from "./department.controller.js";

const departmentRoutes = Router();

departmentRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createDepartmentSchema),
  createDepartmentController,
);

departmentRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateDepartmentSchema),
  updateDepartmentController,
);

departmentRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deleteDepartmentSchema),
  deleteDepartmentController,
);
departmentRoutes.get("/list", authMiddleware, departmentListController);
departmentRoutes.get("/name-id", authMiddleware, departmentNameIdController);
departmentRoutes.get("/:id", authMiddleware, departmentByIdController);

export default departmentRoutes;
