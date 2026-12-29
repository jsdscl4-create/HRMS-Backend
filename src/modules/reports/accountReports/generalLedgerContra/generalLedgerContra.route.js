import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { queryValidationPipe } from "../../../../middleware/validation.middleware.js";
import { generalLedgerContraReportController } from "./generalLedgerContra.controller.js";
import { generalLedgerContraQuerySchema } from "./generalLedgerContra.validation.js";

const generalLedgerContraRoutes = Router();

generalLedgerContraRoutes.get(
  "/",
  authMiddleware,
  queryValidationPipe(generalLedgerContraQuerySchema),
  generalLedgerContraReportController,
);

export default generalLedgerContraRoutes;
