import { Router } from "express";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../middleware/validation.middleware.js";
import {
  createStockReplacementController,
  deleteStockReplacementController,
  stockReplacementDetailController,
  stockReplacementListController,
  updateStockReplacementController,
} from "./stockReplacement.controller.js";
import {
  createStockReplacementSchema,
  deleteStockReplacementSchema,
  updateStockReplacementSchema,
} from "./stockReplacement.validation.js";

const stockReplacementRoutes = Router();

stockReplacementRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createStockReplacementSchema),
  createStockReplacementController,
);

stockReplacementRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateStockReplacementSchema),
  updateStockReplacementController,
);

stockReplacementRoutes.delete(
  "/delete",
  authMiddleware,
  validationPipe(deleteStockReplacementSchema),
  deleteStockReplacementController,
);

stockReplacementRoutes.get(
  "/list",
  authMiddleware,
  stockReplacementListController,
);

stockReplacementRoutes.get(
  "/:stockReplacementId",
  authMiddleware,
  stockReplacementDetailController,
);

export default stockReplacementRoutes;
