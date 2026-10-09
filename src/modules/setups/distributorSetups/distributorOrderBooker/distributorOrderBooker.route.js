import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import {
  bulkCreateDistributorOrderBookerSchema,
  createDistributorOrderBookerSchema,
  deleteDistributorOrderBookerSchema,
  updateDistributorOrderBookerSchema,
} from "./distributorOrderBooker.validation.js";
import {
  bulkCreateDistributorOrderBookerController,
  createDistributorOrderBookerController,
  deleteDistributorOrderBookerController,
  distributorOrderBookerListController,
  updateDistributorOrderBookerController,
} from "./distributorOrderBooker.controller.js";

const distributorOrderBookerRoutes = Router();

distributorOrderBookerRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createDistributorOrderBookerSchema),
  createDistributorOrderBookerController,
);

distributorOrderBookerRoutes.post(
  "/bulk-create",
  authMiddleware,
  validationPipe(bulkCreateDistributorOrderBookerSchema),
  bulkCreateDistributorOrderBookerController,
);

distributorOrderBookerRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateDistributorOrderBookerSchema),
  updateDistributorOrderBookerController,
);

distributorOrderBookerRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deleteDistributorOrderBookerSchema),
  deleteDistributorOrderBookerController,
);

distributorOrderBookerRoutes.get(
  "/list",
  authMiddleware,
  distributorOrderBookerListController,
);

export default distributorOrderBookerRoutes;
