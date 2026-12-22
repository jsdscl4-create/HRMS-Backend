import { Router } from "express";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../middleware/validation.middleware.js";
import {
  createRcController,
  rcListController,
  postRcController,
  unpostRcController,
  updateRcController,
} from "./rc.controller.js";
import {
  createRcSchema,
  postRcSchema,
  unpostRcSchema,
  updateRcSchema,
} from "./rc.validation.js";

const rcRoutes = Router();

rcRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createRcSchema),
  createRcController,
);

rcRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateRcSchema),
  updateRcController,
);

rcRoutes.patch(
  "/post",
  authMiddleware,
  validationPipe(postRcSchema),
  postRcController,
);

rcRoutes.patch(
  "/unpost",
  authMiddleware,
  validationPipe(unpostRcSchema),
  unpostRcController,
);

rcRoutes.get("/list", authMiddleware, rcListController);

export default rcRoutes;
