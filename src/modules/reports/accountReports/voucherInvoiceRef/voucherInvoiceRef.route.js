import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import {
  queryValidationPipe,
  validationPipe,
} from "../../../../middleware/validation.middleware.js";
import {
  voucherInvoiceRefExportController,
  voucherInvoiceRefQueryController,
} from "./voucherInvoiceRef.controller.js";
import {
  voucherInvoiceRefExportSchema,
  voucherInvoiceRefQuerySchema,
} from "./voucherInvoiceRef.validation.js";

const voucherInvoiceRefRoutes = Router();

voucherInvoiceRefRoutes.post(
  "/",
  authMiddleware,
  validationPipe(voucherInvoiceRefQuerySchema),
  voucherInvoiceRefQueryController,
);

voucherInvoiceRefRoutes.get(
  "/export",
  authMiddleware,
  queryValidationPipe(voucherInvoiceRefExportSchema),
  voucherInvoiceRefExportController,
);

export default voucherInvoiceRefRoutes;
