import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import { storeLedgerReportController } from "./storeLedger.controller.js";
import { storeLedgerReportSchema } from "./storeLedger.validation.js";

const storeLedgerRoutes = Router();

storeLedgerRoutes.post(
  "/",
  authMiddleware,
  validationPipe(storeLedgerReportSchema),
  storeLedgerReportController,
);

export default storeLedgerRoutes;
