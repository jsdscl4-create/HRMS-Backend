import { Router } from "express";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../middleware/validation.middleware.js";
import {
  bulkCreateCustomerChequeController,
  createCustomerChequeController,
  customerChequeDetailController,
  customerChequeListController,
  customerChequeOpenInvoicesController,
  customerChequeUnusedController,
  deleteCustomerChequeController,
  updateCustomerChequeController,
  updateCustomerChequeDateController,
  updateCustomerChequeStatusController,
} from "./customerCheque.controller.js";
import {
  bulkCreateCustomerChequeSchema,
  createCustomerChequeSchema,
  updateCustomerChequeDateSchema,
  updateCustomerChequeSchema,
  updateCustomerChequeStatusSchema,
} from "./customerCheque.validation.js";

const customerChequeRoutes = Router();

customerChequeRoutes.post(
  "/",
  authMiddleware,
  validationPipe(createCustomerChequeSchema),
  createCustomerChequeController,
);
customerChequeRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createCustomerChequeSchema),
  createCustomerChequeController,
);
customerChequeRoutes.post(
  "/RealizeCustomerChq",
  authMiddleware,
  validationPipe(createCustomerChequeSchema),
  createCustomerChequeController,
);
customerChequeRoutes.post(
  "/realize",
  authMiddleware,
  validationPipe(createCustomerChequeSchema),
  createCustomerChequeController,
);

customerChequeRoutes.post(
  "/bulk-create",
  authMiddleware,
  validationPipe(bulkCreateCustomerChequeSchema),
  bulkCreateCustomerChequeController,
);

customerChequeRoutes.patch(
  "/status",
  authMiddleware,
  validationPipe(updateCustomerChequeStatusSchema),
  updateCustomerChequeStatusController,
);
customerChequeRoutes.put(
  "/rejectCustomerChq/:id",
  authMiddleware,
  validationPipe(updateCustomerChequeStatusSchema),
  updateCustomerChequeStatusController,
);
customerChequeRoutes.put(
  "/upDateCustomerChq/:id",
  authMiddleware,
  validationPipe(updateCustomerChequeStatusSchema),
  updateCustomerChequeStatusController,
);

customerChequeRoutes.get("/", authMiddleware, customerChequeListController);
customerChequeRoutes.get("/list", authMiddleware, customerChequeListController);
customerChequeRoutes.get(
  "/Allunused",
  authMiddleware,
  customerChequeUnusedController,
);
customerChequeRoutes.get(
  "/allunused",
  authMiddleware,
  customerChequeUnusedController,
);
customerChequeRoutes.get(
  "/unused",
  authMiddleware,
  customerChequeUnusedController,
);
customerChequeRoutes.get(
  "/open-invoices",
  authMiddleware,
  customerChequeOpenInvoicesController,
);

customerChequeRoutes.put(
  "/updatecustomer/:id",
  authMiddleware,
  validationPipe(updateCustomerChequeSchema),
  updateCustomerChequeController,
);
customerChequeRoutes.put(
  "/updateChqDate",
  authMiddleware,
  validationPipe(updateCustomerChequeDateSchema),
  updateCustomerChequeDateController,
);

customerChequeRoutes.delete(
  "/delete/:customerChequeId",
  authMiddleware,
  deleteCustomerChequeController,
);
customerChequeRoutes.delete(
  "/:customerChequeId",
  authMiddleware,
  deleteCustomerChequeController,
);

customerChequeRoutes.get(
  "/:customerChequeId",
  authMiddleware,
  customerChequeDetailController,
);

export default customerChequeRoutes;
