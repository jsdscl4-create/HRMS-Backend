import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import {
  queryValidationPipe,
  validationPipe,
} from "../../../../middleware/validation.middleware.js";
import {
  updateVisitAddressController,
  visitReportController,
} from "./visitReport.controller.js";
import {
  updateVisitAddressSchema,
  visitReportSchema,
} from "./visitReport.validation.js";

const visitReportRoutes = Router();

visitReportRoutes.post(
  "/",
  authMiddleware,
  validationPipe(visitReportSchema),
  visitReportController,
);

visitReportRoutes.get(
  "/",
  authMiddleware,
  queryValidationPipe(visitReportSchema),
  visitReportController,
);

visitReportRoutes.put(
  "/address/:id",
  authMiddleware,
  validationPipe(updateVisitAddressSchema),
  updateVisitAddressController,
);

visitReportRoutes.patch(
  "/address/:id",
  authMiddleware,
  validationPipe(updateVisitAddressSchema),
  updateVisitAddressController,
);

export default visitReportRoutes;
