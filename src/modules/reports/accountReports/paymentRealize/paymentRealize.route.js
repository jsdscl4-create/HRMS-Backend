import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import {
  queryValidationPipe,
  validationPipe,
} from "../../../../middleware/validation.middleware.js";
import {
  paymentRealizeExportController,
  paymentRealizeLookupsController,
  paymentRealizeQueryController,
} from "./paymentRealize.controller.js";
import {
  paymentRealizeExportSchema,
  paymentRealizeQuerySchema,
} from "./paymentRealize.validation.js";

const paymentRealizeRoutes = Router();

paymentRealizeRoutes.get(
  "/lookups",
  authMiddleware,
  paymentRealizeLookupsController,
);

paymentRealizeRoutes.post(
  "/query",
  authMiddleware,
  validationPipe(paymentRealizeQuerySchema),
  paymentRealizeQueryController,
);

paymentRealizeRoutes.get(
  "/export",
  authMiddleware,
  queryValidationPipe(paymentRealizeExportSchema),
  paymentRealizeExportController,
);

export default paymentRealizeRoutes;
