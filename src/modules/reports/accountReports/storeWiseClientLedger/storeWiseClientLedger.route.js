import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import {
  queryValidationPipe,
  validationPipe,
} from "../../../../middleware/validation.middleware.js";
import { storeWiseClientLedgerController } from "./storeWiseClientLedger.controller.js";
import { storeWiseClientLedgerSchema } from "./storeWiseClientLedger.validation.js";

const storeWiseClientLedgerRoutes = Router();

storeWiseClientLedgerRoutes.post(
  "/",
  authMiddleware,
  validationPipe(storeWiseClientLedgerSchema),
  storeWiseClientLedgerController,
);

storeWiseClientLedgerRoutes.get(
  "/",
  authMiddleware,
  queryValidationPipe(storeWiseClientLedgerSchema),
  storeWiseClientLedgerController,
);

export default storeWiseClientLedgerRoutes;
