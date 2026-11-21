import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { queryValidationPipe } from "../../../../middleware/validation.middleware.js";
import {
  logReportController,
  logReportFilterOptionsController,
} from "./logReport.controller.js";
import { logReportQuerySchema } from "./logReport.validation.js";

const logReportRoutes = Router();

logReportRoutes.get(
  "/filter-options",
  authMiddleware,
  logReportFilterOptionsController,
);

logReportRoutes.get(
  "/",
  authMiddleware,
  queryValidationPipe(logReportQuerySchema),
  logReportController,
);

export default logReportRoutes;
