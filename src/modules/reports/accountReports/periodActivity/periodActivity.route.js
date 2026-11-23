import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import {
  queryValidationPipe,
  validationPipe,
} from "../../../../middleware/validation.middleware.js";
import {
  periodActivityExportController,
  periodActivityLookupsController,
  periodActivityQueryController,
} from "./periodActivity.controller.js";
import {
  periodActivityExportSchema,
  periodActivityQuerySchema,
} from "./periodActivity.validation.js";

const periodActivityRoutes = Router();

periodActivityRoutes.get(
  "/lookups",
  authMiddleware,
  periodActivityLookupsController,
);

periodActivityRoutes.post(
  "/query",
  authMiddleware,
  validationPipe(periodActivityQuerySchema),
  periodActivityQueryController,
);

periodActivityRoutes.get(
  "/export",
  authMiddleware,
  queryValidationPipe(periodActivityExportSchema),
  periodActivityExportController,
);

periodActivityRoutes.post(
  "/export",
  authMiddleware,
  validationPipe(periodActivityExportSchema),
  periodActivityExportController,
);

export default periodActivityRoutes;
