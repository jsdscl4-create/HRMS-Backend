import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import { orderBookerWiseInvoiceController } from "./orderBookerWiseInvoice.controller.js";
import { orderBookerWiseInvoiceSchema } from "./orderBookerWiseInvoice.validation.js";

const orderBookerWiseInvoiceRoutes = Router();

orderBookerWiseInvoiceRoutes.post(
  "/",
  authMiddleware,
  validationPipe(orderBookerWiseInvoiceSchema),
  orderBookerWiseInvoiceController,
);

export default orderBookerWiseInvoiceRoutes;
