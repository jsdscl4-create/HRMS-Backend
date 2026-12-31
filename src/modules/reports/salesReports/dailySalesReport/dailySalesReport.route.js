import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import {
  queryValidationPipe,
  validationPipe,
} from "../../../../middleware/validation.middleware.js";
import {
  dailySalesReportController,
  dailySalesReportExportController,
} from "./dailySalesReport.controller.js";
import {
  dailySalesReportExportSchema,
  dailySalesReportQuerySchema,
} from "./dailySalesReport.validation.js";

const dailySalesReportRoutes = Router();

dailySalesReportRoutes.post(
  "/",
  authMiddleware,
  validationPipe(dailySalesReportQuerySchema),
  dailySalesReportController,
);

dailySalesReportRoutes.get(
  "/export",
  authMiddleware,
  queryValidationPipe(dailySalesReportExportSchema),
  dailySalesReportExportController,
);

export default dailySalesReportRoutes;
