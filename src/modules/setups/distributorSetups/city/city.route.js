import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import {
  bulkCreateCitySchema,
  createCitySchema,
  deleteCitySchema,
  updateCitySchema,
} from "./city.validation.js";
import {
  bulkCreateCityController,
  cityListController,
  createCityController,
  deleteCityController,
  updateCityController,
} from "./city.controller.js";

const cityRoutes = Router();

cityRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createCitySchema),
  createCityController,
);

cityRoutes.post(
  "/bulk-create",
  authMiddleware,
  validationPipe(bulkCreateCitySchema),
  bulkCreateCityController,
);

cityRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateCitySchema),
  updateCityController,
);

cityRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deleteCitySchema),
  deleteCityController,
);

cityRoutes.get("/list", authMiddleware, cityListController);

export default cityRoutes;
