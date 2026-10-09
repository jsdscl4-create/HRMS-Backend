import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import {
  chartOfAccountListController,
  chartOfAccountStage4Controller,
  createChartOfAccountController,
  deleteChartOfAccountController,
  updateChartOfAccountController,
} from "./chartOfAccount.controller.js";
import {
  createChartOfAccountSchema,
  deleteChartOfAccountSchema,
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
  "/stage4",
  authMiddleware,
  chartOfAccountStage4Controller,
);

export default chartOfAccountRoutes;
