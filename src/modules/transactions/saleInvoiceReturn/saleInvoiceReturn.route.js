import { Router } from "express";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../middleware/validation.middleware.js";
import {
  bulkCreateSalesInvoiceReturnController,
  bulkPostSalesInvoiceReturnController,
  bulkUnpostSalesInvoiceReturnController,
  createSalesInvoiceReturnController,
  deleteSalesInvoiceReturnController,
  postSalesInvoiceReturnController,
  salesInvoiceReturnDetailController,
  salesInvoiceReturnListController,
  unpostSalesInvoiceReturnController,
  updateSalesInvoiceReturnController,
} from "./saleInvoiceReturn.controller.js";
import {
  bulkCreateSalesInvoiceReturnSchema,
  bulkPostSalesInvoiceReturnSchema,
  bulkUnpostSalesInvoiceReturnSchema,
  createSalesInvoiceReturnSchema,
  deleteSalesInvoiceReturnSchema,
  postSalesInvoiceReturnSchema,
  unpostSalesInvoiceReturnSchema,
  updateSalesInvoiceReturnSchema,
} from "./saleInvoiceReturn.validation.js";

const salesInvoiceReturnRoutes = Router();

salesInvoiceReturnRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createSalesInvoiceReturnSchema),
  createSalesInvoiceReturnController,
);

salesInvoiceReturnRoutes.post(
  "/bulk-create",
  authMiddleware,
  validationPipe(bulkCreateSalesInvoiceReturnSchema),
  bulkCreateSalesInvoiceReturnController,
);

salesInvoiceReturnRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateSalesInvoiceReturnSchema),
  updateSalesInvoiceReturnController,
);

salesInvoiceReturnRoutes.patch(
  "/post",
  authMiddleware,
  validationPipe(postSalesInvoiceReturnSchema),
  postSalesInvoiceReturnController,
);

salesInvoiceReturnRoutes.patch(
  "/bulk-post",
  authMiddleware,
  validationPipe(bulkPostSalesInvoiceReturnSchema),
  bulkPostSalesInvoiceReturnController,
);

salesInvoiceReturnRoutes.patch(
  "/unpost",
  authMiddleware,
  validationPipe(unpostSalesInvoiceReturnSchema),
  unpostSalesInvoiceReturnController,
);

salesInvoiceReturnRoutes.patch(
  "/bulk-unpost",
  authMiddleware,
  validationPipe(bulkUnpostSalesInvoiceReturnSchema),
  bulkUnpostSalesInvoiceReturnController,
);

salesInvoiceReturnRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deleteSalesInvoiceReturnSchema),
  deleteSalesInvoiceReturnController,
);

salesInvoiceReturnRoutes.get(
  "/list",
  authMiddleware,
  salesInvoiceReturnListController,
);

salesInvoiceReturnRoutes.get(
  "/:salesInvoiceReturnId",
  authMiddleware,
  salesInvoiceReturnDetailController,
);

export default salesInvoiceReturnRoutes;
