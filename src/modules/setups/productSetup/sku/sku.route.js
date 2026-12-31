import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import {
  bulkCreateSkuSchema,
  createSkuSchema,
  deleteSkuSchema,
  updateSkuSchema,
} from "./sku.validation.js";
import {
  bulkCreateSkuController,
  createSkuController,
  deleteSkuController,
  skuListController,
  skuOptionsController,
  updateSkuController,
} from "./sku.controller.js";

const skuRoutes = Router();

skuRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createSkuSchema),
  createSkuController,
);

skuRoutes.post(
  "/bulk-create",
  authMiddleware,
  validationPipe(bulkCreateSkuSchema),
  bulkCreateSkuController,
);

skuRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateSkuSchema),
  updateSkuController,
);

skuRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deleteSkuSchema),
  deleteSkuController,
);

skuRoutes.get("/list", authMiddleware, skuListController);
skuRoutes.get("/options", authMiddleware, skuOptionsController);

export default skuRoutes;
