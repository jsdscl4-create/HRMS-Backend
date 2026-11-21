import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { queryValidationPipe } from "../../../../middleware/validation.middleware.js";
import { vendorWiseClientLedgerController } from "./vendorWiseClientLedger.controller.js";
import { vendorWiseClientLedgerQuerySchema } from "./vendorWiseClientLedger.validation.js";

const vendorWiseClientLedgerRoutes = Router();

vendorWiseClientLedgerRoutes.get(
  "/",
  authMiddleware,
  queryValidationPipe(vendorWiseClientLedgerQuerySchema),
  vendorWiseClientLedgerController,
);

export default vendorWiseClientLedgerRoutes;
