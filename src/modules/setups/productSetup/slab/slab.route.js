import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import {
  createSlabSchema,
  deleteSlabSchema,
  updateSlabSchema,
} from "./slab.validation.js";
import {
  createSlabController,
  deleteSlabController,
  slabListController,
  updateSlabController,
} from "./slab.controller.js";

const slabRoutes = Router();

slabRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createSlabSchema),
  createSlabController,
);

slabRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateSlabSchema),
  updateSlabController,
);

slabRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deleteSlabSchema),
  deleteSlabController,
);

slabRoutes.get("/list", authMiddleware, slabListController);

export default slabRoutes;
