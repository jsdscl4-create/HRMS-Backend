import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import {
  bulkCreateBrandSchema,
  createBrandSchema,
  deleteBrandSchema,
  updateBrandSchema,
} from "./brand.validation.js";
import {
  brandListController,
  bulkCreateBrandController,
  createBrandController,
  deleteBrandController,
  updateBrandController,
} from "./brand.controller.js";

const brandRoutes = Router();

brandRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createBrandSchema),
  createBrandController,
);

brandRoutes.post(
  "/bulk-create",
  authMiddleware,
  validationPipe(bulkCreateBrandSchema),
  bulkCreateBrandController,
);

brandRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateBrandSchema),
  updateBrandController,
);

brandRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deleteBrandSchema),
  deleteBrandController,
);

brandRoutes.get("/list", authMiddleware, brandListController);

export default brandRoutes;
