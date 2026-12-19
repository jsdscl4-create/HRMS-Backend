import { Router } from "express";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import {
  queryValidationPipe,
  validationPipe,
} from "../../../middleware/validation.middleware.js";
import {
  addSalesInvoiceRemarksController,
  bulkCreateSalesInvoiceController,
  bulkPostSalesInvoiceController,
  bulkUnpostSalesInvoiceController,
  createSalesInvoiceController,
  deleteSalesInvoiceController,
  postSalesInvoiceController,
  salesInvoiceByIdsController,
  salesInvoiceDetailController,
  salesInvoiceListController,
  salesInvoiceOptionsController,
  salesInvoiceRangeBoundsController,
  salesInvoiceRangeIdsController,
  salesInvoiceOpenByClientController,
  salesInvoiceOpenByClientsController,
  salesInvoiceRemainingByRefsController,
  unpostSalesInvoiceController,
  updateSalesInvoiceController,
} from "./salesInvoice.controller.js";
import {
  addSalesInvoiceRemarksSchema,
  bulkCreateSalesInvoiceSchema,
  bulkPostSalesInvoiceSchema,
  bulkUnpostSalesInvoiceSchema,
  createSalesInvoiceSchema,
  deleteSalesInvoiceSchema,
  postSalesInvoiceSchema,
  salesInvoiceByIdsSchema,
  salesInvoiceOpenByClientsSchema,
  salesInvoiceRangeBoundsSchema,
  salesInvoiceRangeIdsSchema,
  salesInvoiceRemainingByRefsSchema,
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

salesInvoiceRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deleteSalesInvoiceSchema),
  deleteSalesInvoiceController,
);

salesInvoiceRoutes.get("/list", authMiddleware, salesInvoiceListController);

salesInvoiceRoutes.get(
  "/options",
  authMiddleware,
  salesInvoiceOptionsController,
);

salesInvoiceRoutes.get(
  "/range-bounds",
  authMiddleware,
  queryValidationPipe(salesInvoiceRangeBoundsSchema),
  salesInvoiceRangeBoundsController,
);

salesInvoiceRoutes.get(
  "/range-ids",
  authMiddleware,
  queryValidationPipe(salesInvoiceRangeIdsSchema),
  salesInvoiceRangeIdsController,
);

salesInvoiceRoutes.post(
  "/by-ids",
  authMiddleware,
  validationPipe(salesInvoiceByIdsSchema),
  salesInvoiceByIdsController,
);

salesInvoiceRoutes.post(
  "/remaining-by-refs",
  authMiddleware,
  validationPipe(salesInvoiceRemainingByRefsSchema),
  salesInvoiceRemainingByRefsController,
);

salesInvoiceRoutes.get(
  "/open-by-client",
  authMiddleware,
  salesInvoiceOpenByClientController,
);

salesInvoiceRoutes.post(
  "/open-by-clients",
  authMiddleware,
  validationPipe(salesInvoiceOpenByClientsSchema),
  salesInvoiceOpenByClientsController,
);

salesInvoiceRoutes.get(
  "/:salesInvoiceId",
  authMiddleware,
  salesInvoiceDetailController,
);

export default salesInvoiceRoutes;
