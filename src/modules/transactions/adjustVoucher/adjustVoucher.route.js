import { Router } from "express";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../middleware/validation.middleware.js";
import {
  adjustVoucherController,
  invoiceAdjustJvController,
  knockoffDataController,
} from "./adjustVoucher.controller.js";
import {
  adjustVoucherSchema,
  invoiceAdjustJvSchema,
} from "./adjustVoucher.validation.js";

const adjustVoucherRoutes = Router();

adjustVoucherRoutes.post(
  "/adjust",
  authMiddleware,
  validationPipe(adjustVoucherSchema),
  adjustVoucherController,
);

adjustVoucherRoutes.post(
  "/invoice-adjust-jv",
  authMiddleware,
  validationPipe(invoiceAdjustJvSchema),
  invoiceAdjustJvController,
);

adjustVoucherRoutes.get(
  "/knockoff-data/:clientId",
  authMiddleware,
  knockoffDataController,
);

export default adjustVoucherRoutes;
