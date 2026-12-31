import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import {
  createStoreSchema,
  deleteStoreSchema,
  updateStoreSchema,
} from "./store.validation.js";
import {
  createStoreController,
  deleteStoreController,
  storeListController,
  updateStoreController,
} from "./store.controller.js";

const storeRoutes = Router();

storeRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createStoreSchema),
  createStoreController,
);

storeRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateStoreSchema),
  updateStoreController,
);

storeRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deleteStoreSchema),
  deleteStoreController,
);

storeRoutes.get("/list", authMiddleware, storeListController);

export default storeRoutes;
