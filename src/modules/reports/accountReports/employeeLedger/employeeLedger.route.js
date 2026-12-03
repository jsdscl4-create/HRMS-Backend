import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import {
  employeeLedgerReportController,
  employeeSubLedgerController,
} from "./employeeLedger.controller.js";
import {
  employeeLedgerReportSchema,
  employeeSubLedgerSchema,
} from "./employeeLedger.validation.js";

const employeeLedgerRoutes = Router();

employeeLedgerRoutes.post(
  "/",
  authMiddleware,
  validationPipe(employeeLedgerReportSchema),
  employeeLedgerReportController,
);

employeeLedgerRoutes.post(
  "/sub-ledger",
  authMiddleware,
  validationPipe(employeeSubLedgerSchema),
  employeeSubLedgerController,
);

export default employeeLedgerRoutes;
