import { Router } from "express";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../middleware/validation.middleware.js";
import {
  createDistributorSaleInvoiceController,
  deleteDistributorSaleInvoiceController,
  distributorLedgerController,
  distributorPriceListController,
  distributorSaleInvoiceByDistributorsController,
  distributorSaleInvoiceDetailController,
  distributorSaleInvoiceListController,
} from "./saleInvoice.controller.js";
import {
  createDistributorSaleInvoiceSchema,
  deleteDistributorSaleInvoiceSchema,
  distributorSaleInvoiceByDistributorsSchema,
} from "./saleInvoice.validation.js";

const distributorSaleInvoiceRoutes = Router();

distributorSaleInvoiceRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createDistributorSaleInvoiceSchema),
  createDistributorSaleInvoiceController,
);

distributorSaleInvoiceRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deleteDistributorSaleInvoiceSchema),
  deleteDistributorSaleInvoiceController,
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

distributorSaleInvoiceRoutes.post(
  "/open-by-distributors",
  authMiddleware,
  validationPipe(distributorSaleInvoiceByDistributorsSchema),
  distributorSaleInvoiceByDistributorsController,
);

distributorSaleInvoiceRoutes.get(
  "/:distributorSaleInvoiceId",
  authMiddleware,
  distributorSaleInvoiceDetailController,
);

export default distributorSaleInvoiceRoutes;
