import { Router } from "express";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../middleware/validation.middleware.js";
import {
  createAllowanceTypeSchema,
  deleteAllowanceTypeSchema,
  updateAllowanceTypeSchema,
} from "./allowanceType.validation.js";
import {
  allowanceTypeByIdController,
  allowanceTypeListController,
  allowanceTypeNameIdController,
  createAllowanceTypeController,
  deleteAllowanceTypeController,
  updateAllowanceTypeController,
} from "./allowanceType.controller.js";

const allowanceTypeRoutes = Router();

allowanceTypeRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createAllowanceTypeSchema),
  createAllowanceTypeController,
);

allowanceTypeRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateAllowanceTypeSchema),
  updateAllowanceTypeController,
);

allowanceTypeRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deleteAllowanceTypeSchema),
  deleteAllowanceTypeController,
);

allowanceTypeRoutes.get("/list", authMiddleware, allowanceTypeListController);
allowanceTypeRoutes.get(
  "/name-id",
  authMiddleware,
  allowanceTypeNameIdController,
);
allowanceTypeRoutes.get("/:id", authMiddleware, allowanceTypeByIdController);

export default allowanceTypeRoutes;
