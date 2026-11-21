import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { queryValidationPipe } from "../../../../middleware/validation.middleware.js";
import {
  transporterLedgerDetailController,
  transporterLedgerSummaryController,
} from "./transporterLedger.controller.js";
import {
  transporterLedgerDetailQuerySchema,
  transporterLedgerSummaryQuerySchema,
} from "./transporterLedger.validation.js";

const transporterLedgerRoutes = Router();

transporterLedgerRoutes.get(
  "/summary",
  authMiddleware,
  queryValidationPipe(transporterLedgerSummaryQuerySchema),
  transporterLedgerSummaryController,
);

transporterLedgerRoutes.get(
  "/",
  authMiddleware,
  queryValidationPipe(transporterLedgerDetailQuerySchema),
  transporterLedgerDetailController,
);

export default transporterLedgerRoutes;
