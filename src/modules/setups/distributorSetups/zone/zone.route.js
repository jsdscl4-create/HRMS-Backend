import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import {
  bulkCreateZoneSchema,
  createZoneSchema,
  deleteZoneSchema,
  updateZoneSchema,
} from "./zone.validation.js";
import {
  bulkCreateZoneController,
  createZoneController,
  deleteZoneController,
  updateZoneController,
  zoneListController,
} from "./zone.controller.js";

const zoneRoutes = Router();

zoneRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createZoneSchema),
  createZoneController,
);

zoneRoutes.post(
  "/bulk-create",
  authMiddleware,
  validationPipe(bulkCreateZoneSchema),
  bulkCreateZoneController,
);

zoneRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateZoneSchema),
  updateZoneController,
);

zoneRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deleteZoneSchema),
  deleteZoneController,
);

zoneRoutes.get("/list", authMiddleware, zoneListController);

export default zoneRoutes;
