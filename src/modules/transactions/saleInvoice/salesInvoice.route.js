import { Router } from "express";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../middleware/validation.middleware.js";
import {
  addSalesInvoiceRemarksController,
  bulkCreateSalesInvoiceController,
  bulkPostSalesInvoiceController,
  bulkUnpostSalesInvoiceController,
  createSalesInvoiceController,
  postSalesInvoiceController,
  salesInvoiceByIdsController,
  salesInvoiceDetailController,
  salesInvoiceListController,
  salesInvoiceOptionsController,
  unpostSalesInvoiceController,
  updateSalesInvoiceController,
} from "./salesInvoice.controller.js";
import {
  addSalesInvoiceRemarksSchema,
  bulkCreateSalesInvoiceSchema,
  bulkPostSalesInvoiceSchema,
  bulkUnpostSalesInvoiceSchema,
  createSalesInvoiceSchema,
  postSalesInvoiceSchema,
  salesInvoiceByIdsSchema,
  unpostSalesInvoiceSchema,
  updateSalesInvoiceSchema,
} from "./salesInvoice.validation.js";

const salesInvoiceRoutes = Router();

salesInvoiceRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createSalesInvoiceSchema),
  createSalesInvoiceController,
);

salesInvoiceRoutes.post(
  "/bulk-create",
  authMiddleware,
  validationPipe(bulkCreateSalesInvoiceSchema),
  bulkCreateSalesInvoiceController,
);

salesInvoiceRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateSalesInvoiceSchema),
  updateSalesInvoiceController,
);

salesInvoiceRoutes.patch(
  "/post",
  authMiddleware,
  validationPipe(postSalesInvoiceSchema),
  postSalesInvoiceController,
);

salesInvoiceRoutes.patch(
  "/bulk-post",
  authMiddleware,
  validationPipe(bulkPostSalesInvoiceSchema),
  bulkPostSalesInvoiceController,
);

salesInvoiceRoutes.patch(
  "/unpost",
  authMiddleware,
  validationPipe(unpostSalesInvoiceSchema),
  unpostSalesInvoiceController,
);

salesInvoiceRoutes.patch(
  "/bulk-unpost",
  authMiddleware,
  validationPipe(bulkUnpostSalesInvoiceSchema),
  bulkUnpostSalesInvoiceController,
);

salesInvoiceRoutes.patch(
  "/remarks",
  authMiddleware,
  validationPipe(addSalesInvoiceRemarksSchema),
  addSalesInvoiceRemarksController,
);

salesInvoiceRoutes.get("/list", authMiddleware, salesInvoiceListController);

salesInvoiceRoutes.get(
  "/options",
  authMiddleware,
  salesInvoiceOptionsController,
);

salesInvoiceRoutes.post(
  "/by-ids",
  authMiddleware,
  validationPipe(salesInvoiceByIdsSchema),
  salesInvoiceByIdsController,
);

salesInvoiceRoutes.get(
  "/:salesInvoiceId",
  authMiddleware,
  salesInvoiceDetailController,
);

export default salesInvoiceRoutes;
