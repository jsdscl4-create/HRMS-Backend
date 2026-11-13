import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import { invoiceAgingController } from "./invoiceAging.controller.js";
import { invoiceAgingSchema } from "./invoiceAging.validation.js";

const invoiceAgingRoutes = Router();

invoiceAgingRoutes.post(
  "/",
  authMiddleware,
  validationPipe(invoiceAgingSchema),
  invoiceAgingController,
);

export default invoiceAgingRoutes;
