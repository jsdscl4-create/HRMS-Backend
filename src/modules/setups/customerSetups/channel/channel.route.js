import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import {
  bulkCreateChannelSchema,
  createChannelSchema,
  deleteChannelSchema,
  updateChannelSchema,
} from "./channel.validation.js";
import {
  bulkCreateChannelController,
  channelListController,
  createChannelController,
  deleteChannelController,
  updateChannelController,
} from "./channel.controller.js";

const channelRoutes = Router();

channelRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createChannelSchema),
  createChannelController,
);

channelRoutes.post(
  "/bulk-create",
  authMiddleware,
  validationPipe(bulkCreateChannelSchema),
  bulkCreateChannelController,
);

channelRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateChannelSchema),
  updateChannelController,
);

channelRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deleteChannelSchema),
  deleteChannelController,
);

channelRoutes.get("/list", authMiddleware, channelListController);

export default channelRoutes;
