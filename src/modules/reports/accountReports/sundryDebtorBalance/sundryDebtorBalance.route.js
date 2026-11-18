import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import {
  queryValidationPipe,
  validationPipe,
} from "../../../../middleware/validation.middleware.js";
import {
  sundryDebtorBalanceExportController,
  sundryDebtorBalanceQueryController,
} from "./sundryDebtorBalance.controller.js";
import {
  sundryDebtorBalanceExportSchema,
  sundryDebtorBalanceQuerySchema,
} from "./sundryDebtorBalance.validation.js";

const sundryDebtorBalanceRoutes = Router();

sundryDebtorBalanceRoutes.post(
  "/query",
  authMiddleware,
  validationPipe(sundryDebtorBalanceQuerySchema),
  sundryDebtorBalanceQueryController,
);

sundryDebtorBalanceRoutes.get(
  "/export",
  authMiddleware,
  queryValidationPipe(sundryDebtorBalanceExportSchema),
  sundryDebtorBalanceExportController,
);

export default sundryDebtorBalanceRoutes;
