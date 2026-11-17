import { Router } from "express";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../middleware/validation.middleware.js";
import {
  bulkPostStockAdjustmentController,
  bulkUnpostStockAdjustmentController,
  createStockAdjustmentController,
  deleteStockAdjustmentController,
  stockAdjustmentDetailController,
  stockAdjustmentListController,
  updateStockAdjustmentController,
} from "./stockAdjustment.controller.js";
import {
  bulkPostStockAdjustmentSchema,
  bulkUnpostStockAdjustmentSchema,
  createStockAdjustmentSchema,
  deleteStockAdjustmentSchema,
  updateStockAdjustmentSchema,
} from "./stockAdjustment.validation.js";

const stockAdjustmentRoutes = Router();

stockAdjustmentRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createStockAdjustmentSchema),
  createStockAdjustmentController,
);

stockAdjustmentRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateStockAdjustmentSchema),
  updateStockAdjustmentController,
);

stockAdjustmentRoutes.patch(
  "/bulk-post",
  authMiddleware,
  validationPipe(bulkPostStockAdjustmentSchema),
  bulkPostStockAdjustmentController,
);

stockAdjustmentRoutes.patch(
  "/bulk-unpost",
  authMiddleware,
  validationPipe(bulkUnpostStockAdjustmentSchema),
  bulkUnpostStockAdjustmentController,
);

stockAdjustmentRoutes.delete(
  "/delete",
  authMiddleware,
  validationPipe(deleteStockAdjustmentSchema),
  deleteStockAdjustmentController,
);

stockAdjustmentRoutes.get(
  "/list",
  authMiddleware,
  stockAdjustmentListController,
);

stockAdjustmentRoutes.get(
  "/:stockAdjustmentId",
  authMiddleware,
  stockAdjustmentDetailController,
);

export default stockAdjustmentRoutes;
