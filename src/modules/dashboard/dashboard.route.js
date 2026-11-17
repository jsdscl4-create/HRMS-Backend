import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware.js";
import { validationPipe } from "../../middleware/validation.middleware.js";
import {
  bankBalancesController,
  dashboardSummaryController,
  investmentReportExportController,
  investmentReportGenerateController,
  investmentReportLatestController,
} from "./dashboard.controller.js";
import {
  investmentReportExportSchema,
  investmentReportGenerateSchema,
} from "./dashboard.validation.js";

const dashboardRoutes = Router();

dashboardRoutes.get("/BankBalances", authMiddleware, bankBalancesController);
dashboardRoutes.get("/Summary", authMiddleware, dashboardSummaryController);

dashboardRoutes.get(
  "/InvestmentReport/latest",
  authMiddleware,
  investmentReportLatestController,
);

dashboardRoutes.post(
  "/InvestmentReport/generate",
  authMiddleware,
  validationPipe(investmentReportGenerateSchema),
  investmentReportGenerateController,
);

dashboardRoutes.post(
  "/InvestmentReport/export",
  authMiddleware,
  validationPipe(investmentReportExportSchema),
  investmentReportExportController,
);

export default dashboardRoutes;
