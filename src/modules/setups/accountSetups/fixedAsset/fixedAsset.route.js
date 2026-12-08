import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import {
  queryValidationPipe,
  validationPipe,
} from "../../../../middleware/validation.middleware.js";
import {
  createFixedAssetController,
  depreciationPreviewController,
  fixedAssetDetailController,
  fixedAssetListController,
  postDepreciationController,
} from "./fixedAsset.controller.js";
import {
  createFixedAssetSchema,
  depreciationPreviewSchema,
  postDepreciationSchema,
} from "./fixedAsset.validation.js";

const fixedAssetRoutes = Router();

// Static paths before /:id
fixedAssetRoutes.post(
  "/",
  authMiddleware,
  validationPipe(createFixedAssetSchema),
  createFixedAssetController,
);
fixedAssetRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createFixedAssetSchema),
  createFixedAssetController,
);
fixedAssetRoutes.get("/list", authMiddleware, fixedAssetListController);

fixedAssetRoutes.get(
  "/depreciation-preview",
  authMiddleware,
  queryValidationPipe(depreciationPreviewSchema),
  depreciationPreviewController,
);

fixedAssetRoutes.post(
  "/postDepreciation",
  authMiddleware,
  validationPipe(postDepreciationSchema),
  postDepreciationController,
);

fixedAssetRoutes.get("/:id", authMiddleware, fixedAssetDetailController);

export default fixedAssetRoutes;
