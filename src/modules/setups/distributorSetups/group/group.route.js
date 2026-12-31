import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import {
  bulkCreateGroupSchema,
  createGroupSchema,
  deleteGroupSchema,
  updateGroupSchema,
} from "./group.validation.js";
import {
  bulkCreateGroupController,
  createGroupController,
  deleteGroupController,
  groupListController,
  updateGroupController,
} from "./group.controller.js";

const groupRoutes = Router();

groupRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createGroupSchema),
  createGroupController,
);

groupRoutes.post(
  "/bulk-create",
  authMiddleware,
  validationPipe(bulkCreateGroupSchema),
  bulkCreateGroupController,
);

groupRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateGroupSchema),
  updateGroupController,
);

groupRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deleteGroupSchema),
  deleteGroupController,
);

groupRoutes.get("/list", authMiddleware, groupListController);

export default groupRoutes;
