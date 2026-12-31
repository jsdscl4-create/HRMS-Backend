import { Router } from "express";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../middleware/validation.middleware.js";
import {
  bulkCreateTransferOutController,
  bulkPostTransferOutController,
  bulkUnpostTransferOutController,
  createTransferOutController,
  deleteTransferOutController,
  postTransferOutController,
  transferOutDetailController,
  transferOutListController,
  unpostTransferOutController,
  updateTransferOutController,
} from "./transferOut.controller.js";
import {
  bulkCreateTransferOutSchema,
  bulkPostTransferOutSchema,
  bulkUnpostTransferOutSchema,
  createTransferOutSchema,
  deleteTransferOutSchema,
  postTransferOutSchema,
  unpostTransferOutSchema,
  updateTransferOutSchema,
} from "./transferOut.validation.js";

const transferOutRoutes = Router();

transferOutRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createTransferOutSchema),
  createTransferOutController,
);

transferOutRoutes.post(
  "/bulk-create",
  authMiddleware,
  validationPipe(bulkCreateTransferOutSchema),
  bulkCreateTransferOutController,
);

transferOutRoutes.patch(
  "/post",
  authMiddleware,
  validationPipe(postTransferOutSchema),
  postTransferOutController,
);

transferOutRoutes.patch(
  "/bulk-post",
  authMiddleware,
  validationPipe(bulkPostTransferOutSchema),
  bulkPostTransferOutController,
);

transferOutRoutes.patch(
  "/unpost",
  authMiddleware,
  validationPipe(unpostTransferOutSchema),
  unpostTransferOutController,
);

transferOutRoutes.patch(
  "/bulk-unpost",
  authMiddleware,
  validationPipe(bulkUnpostTransferOutSchema),
  bulkUnpostTransferOutController,
);

transferOutRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateTransferOutSchema),
  updateTransferOutController,
);

transferOutRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deleteTransferOutSchema),
  deleteTransferOutController,
);

transferOutRoutes.get("/list", authMiddleware, transferOutListController);

transferOutRoutes.get(
  "/:transferOutId",
  authMiddleware,
  transferOutDetailController,
);

export default transferOutRoutes;
