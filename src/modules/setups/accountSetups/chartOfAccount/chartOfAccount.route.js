import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import {
  chartOfAccountBalanceController,
  chartOfAccountListController,
  chartOfAccountListForReportsController,
  chartOfAccountStage4Controller,
  createChartOfAccountController,
  deleteChartOfAccountController,
  toggleChartOfAccountStatusController,
  updateChartOfAccountController,
} from "./chartOfAccount.controller.js";
import {
  createChartOfAccountSchema,
  deleteChartOfAccountSchema,
  toggleChartOfAccountStatusSchema,
  updateChartOfAccountSchema,
} from "./chartOfAccount.validation.js";

const chartOfAccountRoutes = Router();

chartOfAccountRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createChartOfAccountSchema),
  createChartOfAccountController,
);

chartOfAccountRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateChartOfAccountSchema),
  updateChartOfAccountController,
);

chartOfAccountRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deleteChartOfAccountSchema),
  deleteChartOfAccountController,
);

chartOfAccountRoutes.get(
  "/list",
  authMiddleware,
  chartOfAccountListController,
);

chartOfAccountRoutes.get(
  "/list-for-reports",
  authMiddleware,
  chartOfAccountListForReportsController,
);

chartOfAccountRoutes.get(
  "/stage4",
  authMiddleware,
  chartOfAccountStage4Controller,
);

chartOfAccountRoutes.get(
  "/balance/:id",
  authMiddleware,
  chartOfAccountBalanceController,
);

chartOfAccountRoutes.get(
  "/check-balance/:id",
  authMiddleware,
  chartOfAccountBalanceController,
);

chartOfAccountRoutes.patch(
  "/toggle-status",
  authMiddleware,
  validationPipe(toggleChartOfAccountStatusSchema),
  toggleChartOfAccountStatusController,
);

export default chartOfAccountRoutes;
