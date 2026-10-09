import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import {
  bulkCreateOrderBookerSchema,
  createOrderBookerSchema,
  deleteOrderBookerSchema,
  updateOrderBookerSchema,
} from "./orderBooker.validation.js";
import {
  bulkCreateOrderBookerController,
  createOrderBookerController,
  deleteOrderBookerController,
  orderBookerListController,
  updateOrderBookerController,
} from "./orderBooker.controller.js";

const orderBookerRoutes = Router();

orderBookerRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createOrderBookerSchema),
  createOrderBookerController,
);

orderBookerRoutes.post(
  "/bulk-create",
  authMiddleware,
  validationPipe(bulkCreateOrderBookerSchema),
  bulkCreateOrderBookerController,
);

orderBookerRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateOrderBookerSchema),
  updateOrderBookerController,
);

orderBookerRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deleteOrderBookerSchema),
  deleteOrderBookerController,
);

orderBookerRoutes.get("/list", authMiddleware, orderBookerListController);

export default orderBookerRoutes;
