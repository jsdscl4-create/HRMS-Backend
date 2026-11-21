import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import {
  queryValidationPipe,
  validationPipe,
} from "../../../../middleware/validation.middleware.js";
import {
  chequeTransactionExportController,
  chequeTransactionLookupsController,
  chequeTransactionQueryController,
} from "./chequeTransaction.controller.js";
import {
  chequeTransactionExportSchema,
  chequeTransactionQuerySchema,
} from "./chequeTransaction.validation.js";

const chequeTransactionRoutes = Router();

chequeTransactionRoutes.get(
  "/lookups",
  authMiddleware,
  chequeTransactionLookupsController,
);

chequeTransactionRoutes.post(
  "/query",
  authMiddleware,
  validationPipe(chequeTransactionQuerySchema),
  chequeTransactionQueryController,
);

chequeTransactionRoutes.get(
  "/export",
  authMiddleware,
  queryValidationPipe(chequeTransactionExportSchema),
  chequeTransactionExportController,
);

export default chequeTransactionRoutes;
