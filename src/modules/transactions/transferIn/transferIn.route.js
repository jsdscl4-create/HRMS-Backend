import { Router } from "express";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../middleware/validation.middleware.js";
import {
  bulkCreateTransferInController,
  createTransferInController,
  deleteTransferInController,
  postTransferInController,
  receiveTransferInController,
  transferInDetailController,
  transferInListController,
  updateTransferInController,
} from "./transferIn.controller.js";
import {
  bulkCreateTransferInSchema,
  createTransferInSchema,
  deleteTransferInSchema,
  postTransferInSchema,
  receiveTransferInSchema,
  updateTransferInSchema,
} from "./transferIn.validation.js";

const transferInRoutes = Router();

transferInRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createTransferInSchema),
  createTransferInController,
);

transferInRoutes.post(
  "/bulk-create",
  authMiddleware,
  validationPipe(bulkCreateTransferInSchema),
  bulkCreateTransferInController,
);

transferInRoutes.patch(
  "/post",
  authMiddleware,
  validationPipe(postTransferInSchema),
  postTransferInController,
);

transferInRoutes.patch(
  "/receive",
  authMiddleware,
  validationPipe(receiveTransferInSchema),
  receiveTransferInController,
);

transferInRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateTransferInSchema),
  updateTransferInController,
);

transferInRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deleteTransferInSchema),
  deleteTransferInController,
);

transferInRoutes.get("/list", authMiddleware, transferInListController);

transferInRoutes.get(
  "/:transferInId",
  authMiddleware,
  transferInDetailController,
);

export default transferInRoutes;
