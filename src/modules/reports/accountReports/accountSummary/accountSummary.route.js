import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import {
  queryValidationPipe,
  validationPipe,
} from "../../../../middleware/validation.middleware.js";
import {
  accountSummaryExportController,
  accountSummaryLookupsController,
  accountSummaryQueryController,
} from "./accountSummary.controller.js";
import {
  accountSummaryExportSchema,
  accountSummaryQuerySchema,
} from "./accountSummary.validation.js";

const accountSummaryRoutes = Router();

accountSummaryRoutes.get(
  "/lookups",
  authMiddleware,
  accountSummaryLookupsController,
);

accountSummaryRoutes.post(
  "/query",
  authMiddleware,
  validationPipe(accountSummaryQuerySchema),
  accountSummaryQueryController,
);

accountSummaryRoutes.get(
  "/export",
  authMiddleware,
  queryValidationPipe(accountSummaryExportSchema),
  accountSummaryExportController,
);

accountSummaryRoutes.post(
  "/export",
  authMiddleware,
  validationPipe(accountSummaryExportSchema),
  accountSummaryExportController,
);

export default accountSummaryRoutes;
