import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import {
  queryValidationPipe,
  validationPipe,
} from "../../../../middleware/validation.middleware.js";
import {
  accountActivityExportController,
  accountActivityLookupsController,
  accountActivityQueryController,
} from "./accountActivity.controller.js";
import {
  accountActivityExportSchema,
  accountActivityQuerySchema,
} from "./accountActivity.validation.js";

const accountActivityRoutes = Router();

accountActivityRoutes.get(
  "/lookups",
  authMiddleware,
  accountActivityLookupsController,
);

accountActivityRoutes.post(
  "/query",
  authMiddleware,
  validationPipe(accountActivityQuerySchema),
  accountActivityQueryController,
);

accountActivityRoutes.get(
  "/export",
  authMiddleware,
  queryValidationPipe(accountActivityExportSchema),
  accountActivityExportController,
);

accountActivityRoutes.post(
  "/export",
  authMiddleware,
  validationPipe(accountActivityExportSchema),
  accountActivityExportController,
);

export default accountActivityRoutes;
