import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware.js";
import {
  bankBalancesController,
  dashboardSummaryController,
  investmentReportExportController,
  investmentReportGenerateController,
  investmentReportLatestController,
} from "./dashboard.controller.js";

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
  investmentReportGenerateController,
);
dashboardRoutes.post(
  "/InvestmentReport/export",
  authMiddleware,
  investmentReportExportController,
);

export default dashboardRoutes;
