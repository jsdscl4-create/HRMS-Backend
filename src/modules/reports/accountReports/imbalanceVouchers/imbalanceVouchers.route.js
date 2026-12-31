import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import {
  queryValidationPipe,
  validationPipe,
} from "../../../../middleware/validation.middleware.js";
import {
  imbalanceVouchersExportController,
  imbalanceVouchersLookupsController,
  imbalanceVouchersQueryController,
} from "./imbalanceVouchers.controller.js";
import {
  imbalanceVouchersExportSchema,
  imbalanceVouchersQuerySchema,
} from "./imbalanceVouchers.validation.js";

const imbalanceVouchersRoutes = Router();

imbalanceVouchersRoutes.get(
  "/lookups",
  authMiddleware,
  imbalanceVouchersLookupsController,
);

imbalanceVouchersRoutes.post(
  "/query",
  authMiddleware,
  validationPipe(imbalanceVouchersQuerySchema),
  imbalanceVouchersQueryController,
);

imbalanceVouchersRoutes.get(
  "/export",
  authMiddleware,
  queryValidationPipe(imbalanceVouchersExportSchema),
  imbalanceVouchersExportController,
);

export default imbalanceVouchersRoutes;
