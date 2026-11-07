import { Router } from "express";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../middleware/validation.middleware.js";
import {
  createDistributorSaleInvoiceController,
  distributorLedgerController,
  distributorPriceListController,
  distributorSaleInvoiceDetailController,
  distributorSaleInvoiceListController,
} from "./saleInvoice.controller.js";
import { createDistributorSaleInvoiceSchema } from "./saleInvoice.validation.js";

const distributorSaleInvoiceRoutes = Router();

distributorSaleInvoiceRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createDistributorSaleInvoiceSchema),
  createDistributorSaleInvoiceController,
);

distributorSaleInvoiceRoutes.get(
  "/list",
  authMiddleware,
  distributorSaleInvoiceListController,
);

distributorSaleInvoiceRoutes.get(
  "/ledger/:distributorId",
  authMiddleware,
  distributorLedgerController,
);

distributorSaleInvoiceRoutes.get(
  "/price-list/:distributorId",
  authMiddleware,
  distributorPriceListController,
);

distributorSaleInvoiceRoutes.get(
  "/:distributorSaleInvoiceId",
  authMiddleware,
  distributorSaleInvoiceDetailController,
);

export default distributorSaleInvoiceRoutes;
