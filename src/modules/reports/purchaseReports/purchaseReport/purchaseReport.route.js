import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import { purchaseReportController } from "./purchaseReport.controller.js";
import { purchaseReportSchema } from "./purchaseReport.validation.js";

const purchaseReportRoutes = Router();

purchaseReportRoutes.post(
  "/",
  authMiddleware,
  validationPipe(purchaseReportSchema),
  purchaseReportController,
);

export default purchaseReportRoutes;
