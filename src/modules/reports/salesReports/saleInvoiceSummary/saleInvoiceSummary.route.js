import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import { saleInvoiceSummaryController } from "./saleInvoiceSummary.controller.js";
import { saleInvoiceSummarySchema } from "./saleInvoiceSummary.validation.js";

const saleInvoiceSummaryRoutes = Router();

saleInvoiceSummaryRoutes.post(
  "/",
  authMiddleware,
  validationPipe(saleInvoiceSummarySchema),
  saleInvoiceSummaryController,
);

export default saleInvoiceSummaryRoutes;
