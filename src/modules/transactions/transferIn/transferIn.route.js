import { Router } from "express";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../middleware/validation.middleware.js";
import {
  bulkCreateTransferInController,
  createTransferInController,
  postTransferInController,
  transferInDetailController,
  transferInListController,
} from "./transferIn.controller.js";
import {
  bulkCreateTransferInSchema,
  createTransferInSchema,
  postTransferInSchema,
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

transferInRoutes.get("/list", authMiddleware, transferInListController);

transferInRoutes.get(
  "/:transferInId",
  authMiddleware,
  transferInDetailController,
);

export default transferInRoutes;
