import { Router } from "express";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import {
  queryValidationPipe,
  validationPipe,
} from "../../../middleware/validation.middleware.js";
import {
  rcReportExportController,
  rcReportQueryController,
} from "./rcReport.controller.js";
import {
  rcReportExportSchema,
  rcReportQuerySchema,
} from "./rcReport.validation.js";

const rcReportRoutes = Router();

rcReportRoutes.post(
  "/query",
  authMiddleware,
  validationPipe(rcReportQuerySchema),
  rcReportQueryController,
);

rcReportRoutes.get(
  "/export",
  authMiddleware,
  queryValidationPipe(rcReportExportSchema),
  rcReportExportController,
);

export default rcReportRoutes;
