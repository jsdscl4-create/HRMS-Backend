import { Router } from "express";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../middleware/validation.middleware.js";
import {
  createPurchaseInvoiceController,
  postPurchaseInvoiceController,
  purchaseInvoiceDetailController,
  purchaseInvoiceListController,
  purchaseInvoiceVoucherController,
  unpostPurchaseInvoiceController,
  updatePurchaseInvoiceController,
} from "./purchaseInvoice.controller.js";
import {
  createPurchaseInvoiceSchema,
  postPurchaseInvoiceSchema,
  unpostPurchaseInvoiceSchema,
  updatePurchaseInvoiceSchema,
} from "./purchaseInvoice.validation.js";

const purchaseInvoiceRoutes = Router();

purchaseInvoiceRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createPurchaseInvoiceSchema),
  createPurchaseInvoiceController,
);

purchaseInvoiceRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updatePurchaseInvoiceSchema),
  updatePurchaseInvoiceController,
);

purchaseInvoiceRoutes.patch(
  "/post",
  authMiddleware,
  validationPipe(postPurchaseInvoiceSchema),
  postPurchaseInvoiceController,
);

purchaseInvoiceRoutes.patch(
  "/unpost",
  authMiddleware,
  validationPipe(unpostPurchaseInvoiceSchema),
  unpostPurchaseInvoiceController,
);

purchaseInvoiceRoutes.get(
  "/list",
  authMiddleware,
  purchaseInvoiceListController,
);

purchaseInvoiceRoutes.get(
  "/voucher/:voucherRef",
  authMiddleware,
  purchaseInvoiceVoucherController,
);

purchaseInvoiceRoutes.get(
  "/:purchaseInvoiceId",
  authMiddleware,
  purchaseInvoiceDetailController,
);

export default purchaseInvoiceRoutes;
