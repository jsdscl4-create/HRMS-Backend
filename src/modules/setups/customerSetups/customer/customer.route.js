import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import {
  bulkCreateCustomerSchema,
  createCustomerSchema,
  deleteCustomerSchema,
  updateCustomerSchema,
} from "./customer.validation.js";
import {
  bulkCreateCustomerController,
  createCustomerController,
  customerListController,
  deleteCustomerController,
  updateCustomerController,
} from "./customer.controller.js";

const customerRoutes = Router();

customerRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createCustomerSchema),
  createCustomerController,
);

customerRoutes.post(
  "/bulk-create",
  authMiddleware,
  validationPipe(bulkCreateCustomerSchema),
  bulkCreateCustomerController,
);

customerRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateCustomerSchema),
  updateCustomerController,
);

customerRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deleteCustomerSchema),
  deleteCustomerController,
);

customerRoutes.get("/list", authMiddleware, customerListController);

export default customerRoutes;
