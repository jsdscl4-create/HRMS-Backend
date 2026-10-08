import { Router } from "express";
import { createEmployeeController } from "./Employee.controller.js";
import { createEmployeeSchema } from "./Employee.validation.js";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../middleware/validation.middleware.js";

const employeeRoutes = Router();

employeeRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createEmployeeSchema),
  createEmployeeController,
);

export default employeeRoutes;
