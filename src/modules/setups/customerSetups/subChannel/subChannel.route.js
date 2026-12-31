import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import {
  bulkCreateSubChannelSchema,
  createSubChannelSchema,
  deleteSubChannelSchema,
  updateSubChannelSchema,
} from "./subChannel.validation.js";
import {
  bulkCreateSubChannelController,
  createSubChannelController,
  deleteSubChannelController,
  subChannelListController,
  updateSubChannelController,
} from "./subChannel.controller.js";

const subChannelRoutes = Router();

subChannelRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createSubChannelSchema),
  createSubChannelController,
);

subChannelRoutes.post(
  "/bulk-create",
  authMiddleware,
  validationPipe(bulkCreateSubChannelSchema),
  bulkCreateSubChannelController,
);

subChannelRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateSubChannelSchema),
  updateSubChannelController,
);

subChannelRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deleteSubChannelSchema),
  deleteSubChannelController,
);

subChannelRoutes.get("/list", authMiddleware, subChannelListController);

export default subChannelRoutes;
