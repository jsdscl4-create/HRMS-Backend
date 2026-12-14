import { Router } from "express";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import {
  queryValidationPipe,
  validationPipe,
} from "../../../middleware/validation.middleware.js";
import {
  costingAvgRateReportController,
  costingRatesController,
  costingRecalculateController,
  costingRecalculateWithRatesController,
  costingReportController,
} from "./costing.controller.js";
import {
  costingAvgRateQuerySchema,
  costingRatesQuerySchema,
  costingRecalculateBodySchema,
  costingRecalculateWithRatesBodySchema,
  costingReportQuerySchema,
} from "./costing.validation.js";

const costingRoutes = Router();

costingRoutes.get(
  "/avg-rate-report",
  authMiddleware,
  queryValidationPipe(costingAvgRateQuerySchema),
  costingAvgRateReportController,
);

costingRoutes.get(
  "/rates",
  authMiddleware,
  queryValidationPipe(costingRatesQuerySchema),
  costingRatesController,
);

costingRoutes.get(
  "/report",
  authMiddleware,
  queryValidationPipe(costingReportQuerySchema),
  costingReportController,
);

costingRoutes.post(
  "/recalculate",
  authMiddleware,
  validationPipe(costingRecalculateBodySchema),
  costingRecalculateController,
);

costingRoutes.post(
  "/recalculate-with-rates",
  authMiddleware,
  validationPipe(costingRecalculateWithRatesBodySchema),
  costingRecalculateWithRatesController,
);

export default costingRoutes;
