import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import {
  createOpeningInventoryController,
  deleteOpeningInventoryController,
  deleteOpeningInventoryYearController,
  openingInventoryDetailController,
  openingInventoryListController,
  openingInventoryYearsController,
  updateOpeningInventoryController,
  updateOpeningInventoryStatusController,
} from "./openingInventory.controller.js";
import {
  createOpeningInventorySchema,
  deleteOpeningInventorySchema,
  deleteOpeningInventoryYearSchema,
  updateOpeningInventorySchema,
  updateOpeningInventoryStatusSchema,
} from "./openingInventory.validation.js";

const openingInventoryRoutes = Router();

openingInventoryRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createOpeningInventorySchema),
  createOpeningInventoryController,
);

openingInventoryRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateOpeningInventorySchema),
  updateOpeningInventoryController,
);

openingInventoryRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deleteOpeningInventorySchema),
  deleteOpeningInventoryController,
);

openingInventoryRoutes.patch(
  "/delete-year",
  authMiddleware,
  validationPipe(deleteOpeningInventoryYearSchema),
  deleteOpeningInventoryYearController,
);

openingInventoryRoutes.patch(
  "/status",
  authMiddleware,
  validationPipe(updateOpeningInventoryStatusSchema),
  updateOpeningInventoryStatusController,
);

openingInventoryRoutes.get(
  "/list",
  authMiddleware,
  openingInventoryListController,
);

openingInventoryRoutes.get(
  "/years",
  authMiddleware,
  openingInventoryYearsController,
);

openingInventoryRoutes.get(
  "/:openingInventoryId",
  authMiddleware,
  openingInventoryDetailController,
);

export default openingInventoryRoutes;
