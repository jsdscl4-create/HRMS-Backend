import { Router } from "express";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../middleware/validation.middleware.js";
import { adjustVoucherController } from "./adjustVoucher.controller.js";
import { adjustVoucherSchema } from "./adjustVoucher.validation.js";

const adjustVoucherRoutes = Router();

adjustVoucherRoutes.post(
  "/adjust",
  authMiddleware,
  validationPipe(adjustVoucherSchema),
  adjustVoucherController,
);

export default adjustVoucherRoutes;
