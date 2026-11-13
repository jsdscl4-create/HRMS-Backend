import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import { dailySalesReportController } from "./dailySalesReport.controller.js";
import { dailySalesReportSchema } from "./dailySalesReport.validation.js";

const dailySalesReportRoutes = Router();

dailySalesReportRoutes.post(
  "/",
  authMiddleware,
  validationPipe(dailySalesReportSchema),
  dailySalesReportController,
);

export default dailySalesReportRoutes;
