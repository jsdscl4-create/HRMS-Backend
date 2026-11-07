import { Router } from "express";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../middleware/validation.middleware.js";
import {
  bulkCreateCustomerChequeController,
  createCustomerChequeController,
  customerChequeDetailController,
  customerChequeListController,
  updateCustomerChequeStatusController,
} from "./customerCheque.controller.js";
import {
  bulkCreateCustomerChequeSchema,
  createCustomerChequeSchema,
  updateCustomerChequeStatusSchema,
} from "./customerCheque.validation.js";

const customerChequeRoutes = Router();

customerChequeRoutes.post(
  "/create",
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

customerChequeRoutes.get("/list", authMiddleware, customerChequeListController);

customerChequeRoutes.get(
  "/:customerChequeId",
  authMiddleware,
  customerChequeDetailController,
);

export default customerChequeRoutes;
