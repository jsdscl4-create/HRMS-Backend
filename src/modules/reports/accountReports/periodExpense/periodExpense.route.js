import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import {
  queryValidationPipe,
  validationPipe,
} from "../../../../middleware/validation.middleware.js";
import {
  periodExpenseExportController,
  periodExpenseLookupsController,
  periodExpenseQueryController,
} from "./periodExpense.controller.js";
import {
  periodExpenseExportSchema,
  periodExpenseQuerySchema,
} from "./periodExpense.validation.js";

const periodExpenseRoutes = Router();

periodExpenseRoutes.get(
  "/lookups",
  authMiddleware,
  periodExpenseLookupsController,
);

periodExpenseRoutes.post(
  "/query",
  authMiddleware,
  validationPipe(periodExpenseQuerySchema),
  periodExpenseQueryController,
);

periodExpenseRoutes.get(
  "/export",
  authMiddleware,
  queryValidationPipe(periodExpenseExportSchema),
  periodExpenseExportController,
);

periodExpenseRoutes.post(
  "/export",
  authMiddleware,
  validationPipe(periodExpenseExportSchema),
  periodExpenseExportController,
);

export default periodExpenseRoutes;
