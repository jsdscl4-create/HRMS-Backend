import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import {
  queryValidationPipe,
  validationPipe,
} from "../../../../middleware/validation.middleware.js";
import { distributorStockFlowReportController } from "./distributorStockFlow.controller.js";
import { distributorStockFlowReportSchema } from "./distributorStockFlow.validation.js";

const distributorStockFlowRoutes = Router();

distributorStockFlowRoutes.post(
  "/",
  authMiddleware,
  validationPipe(distributorStockFlowReportSchema),
  distributorStockFlowReportController,
);

distributorStockFlowRoutes.get(
  "/",
  authMiddleware,
  queryValidationPipe(distributorStockFlowReportSchema),
  distributorStockFlowReportController,
);

export default distributorStockFlowRoutes;
