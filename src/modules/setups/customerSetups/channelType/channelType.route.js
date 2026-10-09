import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import {
  bulkCreateChannelTypeSchema,
  createChannelTypeSchema,
  deleteChannelTypeSchema,
  updateChannelTypeSchema,
} from "./channelType.validation.js";
import {
  bulkCreateChannelTypeController,
  channelTypeListController,
  createChannelTypeController,
  deleteChannelTypeController,
  updateChannelTypeController,
} from "./channelType.controller.js";

const channelTypeRoutes = Router();

channelTypeRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createChannelTypeSchema),
  createChannelTypeController,
);

channelTypeRoutes.post(
  "/bulk-create",
  authMiddleware,
  validationPipe(bulkCreateChannelTypeSchema),
  bulkCreateChannelTypeController,
);

channelTypeRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateChannelTypeSchema),
  updateChannelTypeController,
);

channelTypeRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deleteChannelTypeSchema),
  deleteChannelTypeController,
);

channelTypeRoutes.get("/list", authMiddleware, channelTypeListController);

export default channelTypeRoutes;
