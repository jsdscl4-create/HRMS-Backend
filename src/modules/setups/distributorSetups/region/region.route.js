import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import {
  bulkCreateRegionSchema,
  createRegionSchema,
  deleteRegionSchema,
  updateRegionSchema,
} from "./region.validation.js";
import {
  bulkCreateRegionController,
  createRegionController,
  deleteRegionController,
  regionListController,
  updateRegionController,
} from "./region.controller.js";

const regionRoutes = Router();

regionRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createRegionSchema),
  createRegionController,
);

regionRoutes.post(
  "/bulk-create",
  authMiddleware,
  validationPipe(bulkCreateRegionSchema),
  bulkCreateRegionController,
);

regionRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateRegionSchema),
  updateRegionController,
);

regionRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deleteRegionSchema),
  deleteRegionController,
);

regionRoutes.get("/list", authMiddleware, regionListController);

export default regionRoutes;
