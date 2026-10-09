import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import {
  bulkCreateCategorySchema,
  createCategorySchema,
  deleteCategorySchema,
  updateCategorySchema,
} from "./category.validation.js";
import {
  bulkCreateCategoryController,
  categoryListController,
  createCategoryController,
  deleteCategoryController,
  updateCategoryController,
} from "./category.controller.js";

const categoryRoutes = Router();

categoryRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createCategorySchema),
  createCategoryController,
);

categoryRoutes.post(
  "/bulk-create",
  authMiddleware,
  validationPipe(bulkCreateCategorySchema),
  bulkCreateCategoryController,
);

categoryRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateCategorySchema),
  updateCategoryController,
);

categoryRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deleteCategorySchema),
  deleteCategoryController,
);

categoryRoutes.get("/list", authMiddleware, categoryListController);

export default categoryRoutes;
