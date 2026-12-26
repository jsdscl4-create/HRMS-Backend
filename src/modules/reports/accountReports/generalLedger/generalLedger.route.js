import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import {
  queryValidationPipe,
  validationPipe,
} from "../../../../middleware/validation.middleware.js";
import { generalLedgerReportController } from "./generalLedger.controller.js";
import { generalLedgerReportSchema } from "./generalLedger.validation.js";
import { generalLedgerContraReportController } from "../generalLedgerContra/generalLedgerContra.controller.js";
import { generalLedgerContraQuerySchema } from "../generalLedgerContra/generalLedgerContra.validation.js";

const generalLedgerRoutes = Router();

generalLedgerRoutes.post(
  "/",
  authMiddleware,
  validationPipe(generalLedgerReportSchema),
  generalLedgerReportController,
);

generalLedgerRoutes.get(
  "/ContraAccount",
  authMiddleware,
  queryValidationPipe(generalLedgerContraQuerySchema),
  generalLedgerContraReportController,
);

export default generalLedgerRoutes;
