import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import { trialBalanceReportController } from "./trialBalance.controller.js";
import { trialBalanceReportSchema } from "./trialBalance.validation.js";

const trialBalanceRoutes = Router();

trialBalanceRoutes.post(
  "/",
  authMiddleware,
  validationPipe(trialBalanceReportSchema),
  trialBalanceReportController,
);

export default trialBalanceRoutes;
