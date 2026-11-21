import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import { taxReportController } from "./taxReport.controller.js";
import { taxReportSchema } from "./taxReport.validation.js";

const taxReportRoutes = Router();

taxReportRoutes.post(
  "/",
  authMiddleware,
  validationPipe(taxReportSchema),
  taxReportController,
);

export default taxReportRoutes;
