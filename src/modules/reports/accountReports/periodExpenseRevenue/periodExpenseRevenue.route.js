import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import {
  queryValidationPipe,
  validationPipe,
} from "../../../../middleware/validation.middleware.js";
import {
  periodExpenseRevenueExportController,
  periodExpenseRevenueLookupsController,
  periodExpenseRevenueQueryController,
} from "./periodExpenseRevenue.controller.js";
import {
  periodExpenseRevenueExportSchema,
  periodExpenseRevenueQuerySchema,
} from "./periodExpenseRevenue.validation.js";

const periodExpenseRevenueRoutes = Router();

periodExpenseRevenueRoutes.get(
  "/lookups",
  authMiddleware,
  periodExpenseRevenueLookupsController,
);

periodExpenseRevenueRoutes.post(
  "/query",
  authMiddleware,
  validationPipe(periodExpenseRevenueQuerySchema),
  periodExpenseRevenueQueryController,
);

periodExpenseRevenueRoutes.get(
  "/export",
  authMiddleware,
  queryValidationPipe(periodExpenseRevenueExportSchema),
  periodExpenseRevenueExportController,
);

periodExpenseRevenueRoutes.post(
  "/export",
  authMiddleware,
  validationPipe(periodExpenseRevenueExportSchema),
  periodExpenseRevenueExportController,
);

export default periodExpenseRevenueRoutes;
