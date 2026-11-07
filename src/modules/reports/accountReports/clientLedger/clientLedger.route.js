import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import { clientLedgerReportController } from "./clientLedger.controller.js";
import { clientLedgerReportSchema } from "./clientLedger.validation.js";

const clientLedgerRoutes = Router();

clientLedgerRoutes.post(
  "/",
  authMiddleware,
  validationPipe(clientLedgerReportSchema),
  clientLedgerReportController,
);

export default clientLedgerRoutes;
