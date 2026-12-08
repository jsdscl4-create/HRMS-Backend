import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import {
  createInvoiceOpeningController,
  deleteInvoiceOpeningController,
  invoiceOpeningDetailController,
  invoiceOpeningListController,
  invoiceOpeningRemainingController,
  updateInvoiceOpeningController,
} from "./invoiceOpening.controller.js";
import {
  createInvoiceOpeningSchema,
  deleteInvoiceOpeningSchema,
  updateInvoiceOpeningSchema,
} from "./invoiceOpening.validation.js";

const invoiceOpeningRoutes = Router();

invoiceOpeningRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createInvoiceOpeningSchema),
  createInvoiceOpeningController,
);

invoiceOpeningRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateInvoiceOpeningSchema),
  updateInvoiceOpeningController,
);

invoiceOpeningRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deleteInvoiceOpeningSchema),
  deleteInvoiceOpeningController,
);

invoiceOpeningRoutes.get("/list", authMiddleware, invoiceOpeningListController);

invoiceOpeningRoutes.get(
  "/remaining",
  authMiddleware,
  invoiceOpeningRemainingController,
);

invoiceOpeningRoutes.get(
  "/:id",
  authMiddleware,
  invoiceOpeningDetailController,
);

export default invoiceOpeningRoutes;
