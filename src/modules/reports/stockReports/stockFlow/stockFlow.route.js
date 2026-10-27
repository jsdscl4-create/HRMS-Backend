import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import { stockFlowReportController } from "./stockFlow.controller.js";
import { stockFlowReportSchema } from "./stockFlow.validation.js";

const stockFlowRoutes = Router();

stockFlowRoutes.post(
  "/",
  authMiddleware,
  validationPipe(stockFlowReportSchema),
  stockFlowReportController,
);

export default stockFlowRoutes;
