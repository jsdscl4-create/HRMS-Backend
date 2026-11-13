import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import { invoicePaymentAgingController } from "./invoicePaymentAging.controller.js";
import { invoicePaymentAgingSchema } from "./invoicePaymentAging.validation.js";

const invoicePaymentAgingRoutes = Router();

invoicePaymentAgingRoutes.post(
  "/",
  authMiddleware,
  validationPipe(invoicePaymentAgingSchema),
  invoicePaymentAgingController,
);

export default invoicePaymentAgingRoutes;
