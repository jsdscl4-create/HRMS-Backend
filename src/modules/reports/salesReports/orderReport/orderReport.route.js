import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import { orderReportController } from "./orderReport.controller.js";
import { orderReportSchema } from "./orderReport.validation.js";

const orderReportRoutes = Router();

orderReportRoutes.post(
  "/",
  authMiddleware,
  validationPipe(orderReportSchema),
  orderReportController,
);

export default orderReportRoutes;
