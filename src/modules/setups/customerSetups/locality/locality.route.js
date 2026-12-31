import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import {
  bulkCreateLocalitySchema,
  createLocalitySchema,
  deleteLocalitySchema,
  updateLocalitySchema,
} from "./locality.validation.js";
import {
  bulkCreateLocalityController,
  createLocalityController,
  deleteLocalityController,
  localityListController,
  updateLocalityController,
} from "./locality.controller.js";

const localityRoutes = Router();

localityRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createLocalitySchema),
  createLocalityController,
);

localityRoutes.post(
  "/bulk-create",
  authMiddleware,
  validationPipe(bulkCreateLocalitySchema),
  bulkCreateLocalityController,
);

localityRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateLocalitySchema),
  updateLocalityController,
);

localityRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deleteLocalitySchema),
  deleteLocalityController,
);

localityRoutes.get("/list", authMiddleware, localityListController);

export default localityRoutes;
