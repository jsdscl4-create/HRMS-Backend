import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import { investmentReportBetweenController } from "./investmentReportBetween.controller.js";
import { investmentReportBetweenSchema } from "./investmentReportBetween.validation.js";

const investmentReportBetweenRoutes = Router();

investmentReportBetweenRoutes.post(
  "/",
  authMiddleware,
  validationPipe(investmentReportBetweenSchema),
  investmentReportBetweenController,
);

export default investmentReportBetweenRoutes;
