import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import {
  bulkCreateMasterSkuSchema,
  createMasterSkuSchema,
  deleteMasterSkuSchema,
  updateMasterSkuSchema,
} from "./masterSku.validation.js";
import {
  bulkCreateMasterSkuController,
  createMasterSkuController,
  deleteMasterSkuController,
  masterSkuListController,
  updateMasterSkuController,
} from "./masterSku.controller.js";

const masterSkuRoutes = Router();

masterSkuRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createMasterSkuSchema),
  createMasterSkuController,
);

masterSkuRoutes.post(
  "/bulk-create",
  authMiddleware,
  validationPipe(bulkCreateMasterSkuSchema),
  bulkCreateMasterSkuController,
);

masterSkuRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateMasterSkuSchema),
  updateMasterSkuController,
);

masterSkuRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deleteMasterSkuSchema),
  deleteMasterSkuController,
);

masterSkuRoutes.get("/list", authMiddleware, masterSkuListController);

export default masterSkuRoutes;
