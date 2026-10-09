import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import {
  bulkCreateTerritorySchema,
  createTerritorySchema,
  deleteTerritorySchema,
  updateTerritorySchema,
} from "./territory.validation.js";
import {
  bulkCreateTerritoryController,
  createTerritoryController,
  deleteTerritoryController,
  territoryListController,
  updateTerritoryController,
} from "./territory.controller.js";

const territoryRoutes = Router();

territoryRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createTerritorySchema),
  createTerritoryController,
);

territoryRoutes.post(
  "/bulk-create",
  authMiddleware,
  validationPipe(bulkCreateTerritorySchema),
  bulkCreateTerritoryController,
);

territoryRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateTerritorySchema),
  updateTerritoryController,
);

territoryRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deleteTerritorySchema),
  deleteTerritoryController,
);

territoryRoutes.get("/list", authMiddleware, territoryListController);

export default territoryRoutes;
