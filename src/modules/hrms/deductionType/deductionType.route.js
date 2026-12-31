import { Router } from "express";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../middleware/validation.middleware.js";
import {
  createDeductionTypeSchema,
  deleteDeductionTypeSchema,
  updateDeductionTypeSchema,
} from "./deductionType.validation.js";
import {
  createDeductionTypeController,
  deductionTypeByIdController,
  deductionTypeListController,
  deductionTypeNameIdController,
  deleteDeductionTypeController,
  updateDeductionTypeController,
} from "./deductionType.controller.js";

const deductionTypeRoutes = Router();

deductionTypeRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createDeductionTypeSchema),
  createDeductionTypeController,
);

deductionTypeRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateDeductionTypeSchema),
  updateDeductionTypeController,
);

deductionTypeRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deleteDeductionTypeSchema),
  deleteDeductionTypeController,
);
deductionTypeRoutes.get("/list", authMiddleware, deductionTypeListController);
deductionTypeRoutes.get(
  "/name-id",
  authMiddleware,
  deductionTypeNameIdController,
);
deductionTypeRoutes.get("/:id", authMiddleware, deductionTypeByIdController);

export default deductionTypeRoutes;
