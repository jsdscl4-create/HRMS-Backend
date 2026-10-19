import { Router } from "express";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../middleware/validation.middleware.js";
import {
  bulkCreateStockReplacementController,
  bulkPostStockReplacementController,
  bulkUnpostStockReplacementController,
  createStockReplacementController,
  deleteStockReplacementController,
  postStockReplacementController,
  stockReplacementDetailController,
  stockReplacementListController,
  unpostStockReplacementController,
  updateStockReplacementController,
} from "./stockReplacement.controller.js";
import {
  bulkCreateStockReplacementSchema,
  bulkPostStockReplacementSchema,
  bulkUnpostStockReplacementSchema,
  createStockReplacementSchema,
  deleteStockReplacementSchema,
  postStockReplacementSchema,
  unpostStockReplacementSchema,
  updateStockReplacementSchema,
} from "./stockReplacement.validation.js";

const stockReplacementRoutes = Router();

stockReplacementRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createStockReplacementSchema),
  createStockReplacementController,
);

stockReplacementRoutes.post(
  "/bulk-create",
  authMiddleware,
  validationPipe(bulkCreateStockReplacementSchema),
  bulkCreateStockReplacementController,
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

stockReplacementRoutes.patch(
  "/post",
  authMiddleware,
  validationPipe(postStockReplacementSchema),
  postStockReplacementController,
);

stockReplacementRoutes.patch(
  "/bulk-post",
  authMiddleware,
  validationPipe(bulkPostStockReplacementSchema),
  bulkPostStockReplacementController,
);

stockReplacementRoutes.patch(
  "/unpost",
  authMiddleware,
  validationPipe(unpostStockReplacementSchema),
  unpostStockReplacementController,
);

stockReplacementRoutes.patch(
  "/bulk-unpost",
  authMiddleware,
  validationPipe(bulkUnpostStockReplacementSchema),
  bulkUnpostStockReplacementController,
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
