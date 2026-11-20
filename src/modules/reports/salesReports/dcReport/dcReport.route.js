import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import { dcReportController } from "./dcReport.controller.js";
import { dcReportSchema } from "./dcReport.validation.js";

const dcReportRoutes = Router();

dcReportRoutes.post(
  "/",
  authMiddleware,
  validationPipe(dcReportSchema),
  dcReportController,
);

export default dcReportRoutes;
