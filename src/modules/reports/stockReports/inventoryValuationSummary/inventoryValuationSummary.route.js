import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import {
  inventoryValuationSummaryController,
  inventoryValuationUpdateRatesController,
} from "./inventoryValuationSummary.controller.js";
import {
  inventoryValuationSummarySchema,
  inventoryValuationUpdateRatesSchema,
} from "./inventoryValuationSummary.validation.js";

const inventoryValuationSummaryRoutes = Router();

inventoryValuationSummaryRoutes.post(
  "/",
  authMiddleware,
  validationPipe(inventoryValuationSummarySchema),
  inventoryValuationSummaryController,
);

inventoryValuationSummaryRoutes.post(
  "/update-rates",
  authMiddleware,
  validationPipe(inventoryValuationUpdateRatesSchema),
  inventoryValuationUpdateRatesController,
);

export default inventoryValuationSummaryRoutes;
