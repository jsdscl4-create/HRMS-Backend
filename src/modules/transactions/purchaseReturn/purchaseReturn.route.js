import { Router } from "express";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../middleware/validation.middleware.js";
import {
  bulkCreatePurchaseReturnController,
  bulkPostPurchaseReturnController,
  bulkUnpostPurchaseReturnController,
  createPurchaseReturnController,
  deletePurchaseReturnController,
  postPurchaseReturnController,
  purchaseReturnDetailController,
  purchaseReturnListController,
  unpostPurchaseReturnController,
} from "./purchaseReturn.controller.js";
import {
  bulkCreatePurchaseReturnSchema,
  bulkPostPurchaseReturnSchema,
  bulkUnpostPurchaseReturnSchema,
  createPurchaseReturnSchema,
  deletePurchaseReturnSchema,
  postPurchaseReturnSchema,
  unpostPurchaseReturnSchema,
} from "./purchaseReturn.validation.js";

const purchaseReturnRoutes = Router();

purchaseReturnRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createPurchaseReturnSchema),
  createPurchaseReturnController,
);

purchaseReturnRoutes.post(
  "/bulk-create",
  authMiddleware,
  validationPipe(bulkCreatePurchaseReturnSchema),
  bulkCreatePurchaseReturnController,
);

purchaseReturnRoutes.patch(
  "/post",
  authMiddleware,
  validationPipe(postPurchaseReturnSchema),
  postPurchaseReturnController,
);

purchaseReturnRoutes.patch(
  "/bulk-post",
  authMiddleware,
  validationPipe(bulkPostPurchaseReturnSchema),
  bulkPostPurchaseReturnController,
);

purchaseReturnRoutes.patch(
  "/unpost",
  authMiddleware,
  validationPipe(unpostPurchaseReturnSchema),
  unpostPurchaseReturnController,
);

purchaseReturnRoutes.patch(
  "/bulk-unpost",
  authMiddleware,
  validationPipe(bulkUnpostPurchaseReturnSchema),
  bulkUnpostPurchaseReturnController,
);

purchaseReturnRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deletePurchaseReturnSchema),
  deletePurchaseReturnController,
);

purchaseReturnRoutes.get(
  "/list",
  authMiddleware,
  purchaseReturnListController,
);

purchaseReturnRoutes.get(
  "/:purchaseReturnId",
  authMiddleware,
  purchaseReturnDetailController,
);

export default purchaseReturnRoutes;
