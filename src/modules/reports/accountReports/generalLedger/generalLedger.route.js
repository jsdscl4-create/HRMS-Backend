import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import { generalLedgerReportController } from "./generalLedger.controller.js";
import { generalLedgerReportSchema } from "./generalLedger.validation.js";

const generalLedgerRoutes = Router();

generalLedgerRoutes.post(
  "/",
  authMiddleware,
  validationPipe(generalLedgerReportSchema),
  generalLedgerReportController,
);

export default generalLedgerRoutes;
