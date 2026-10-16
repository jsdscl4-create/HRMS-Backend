import { Router } from "express";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../middleware/validation.middleware.js";
import {
  bulkCreateTransferOutController,
  bulkPostTransferOutController,
  createTransferOutController,
  postTransferOutController,
  transferOutDetailController,
  transferOutListController,
} from "./transferOut.controller.js";
import {
  bulkCreateTransferOutSchema,
  bulkPostTransferOutSchema,
  createTransferOutSchema,
  postTransferOutSchema,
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

transferOutRoutes.get("/list", authMiddleware, transferOutListController);

transferOutRoutes.get(
  "/:transferOutId",
  authMiddleware,
  transferOutDetailController,
);

export default transferOutRoutes;
