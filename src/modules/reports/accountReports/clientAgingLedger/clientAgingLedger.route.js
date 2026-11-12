import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import { clientAgingLedgerController } from "./clientAgingLedger.controller.js";
import { clientAgingLedgerSchema } from "./clientAgingLedger.validation.js";

const clientAgingLedgerRoutes = Router();

clientAgingLedgerRoutes.post(
  "/",
  authMiddleware,
  validationPipe(clientAgingLedgerSchema),
  clientAgingLedgerController,
);

export default clientAgingLedgerRoutes;
