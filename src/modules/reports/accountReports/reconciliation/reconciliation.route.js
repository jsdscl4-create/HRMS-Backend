import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { queryValidationPipe } from "../../../../middleware/validation.middleware.js";
import {
  reconciliationMetaController,
  reconciliationReportController,
} from "./reconciliation.controller.js";
import { reconciliationReportQuerySchema } from "./reconciliation.validation.js";

const reconciliationRoutes = Router();

reconciliationRoutes.get(
  "/meta",
  authMiddleware,
  reconciliationMetaController,
);

reconciliationRoutes.get(
  "/",
  authMiddleware,
  queryValidationPipe(reconciliationReportQuerySchema),
  reconciliationReportController,
);

export default reconciliationRoutes;
