import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import {
  createPriceListController,
  priceListListController,
  updatePriceListController,
} from "./priceList.controller.js";
import {
  createPriceListSchema,
  updatePriceListSchema,
} from "./priceList.validation.js";

const priceListRoutes = Router();

priceListRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createPriceListSchema),
  createPriceListController,
);

priceListRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updatePriceListSchema),
  updatePriceListController,
);

priceListRoutes.get("/list", authMiddleware, priceListListController);

export default priceListRoutes;
