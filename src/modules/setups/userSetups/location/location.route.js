import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import {
  createLocationSchema,
  deleteLocationSchema,
  updateLocationSchema,
} from "./location.validation.js";
import {
  createLocationController,
  deleteLocationController,
  locationListController,
  updateLocationController,
} from "./location.controller.js";

const locationRoutes = Router();

locationRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createLocationSchema),
  createLocationController,
);

locationRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateLocationSchema),
  updateLocationController,
);

locationRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deleteLocationSchema),
  deleteLocationController,
);

locationRoutes.get("/list", authMiddleware, locationListController);

export default locationRoutes;
