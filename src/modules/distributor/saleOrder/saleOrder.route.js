import { Router } from "express";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../middleware/validation.middleware.js";
import {
  createSaleOrderController,
  saleOrderCreditCheckController,
  saleOrderDetailController,
  saleOrderListController,
  updateSaleOrderStatusController,
} from "./saleOrder.controller.js";
import {
  createSaleOrderSchema,
  saleOrderCreditCheckSchema,
  updateSaleOrderStatusSchema,
} from "./saleOrder.validation.js";

const saleOrderRoutes = Router();

saleOrderRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createSaleOrderSchema),
  createSaleOrderController,
);

saleOrderRoutes.post(
  "/credit-check",
  authMiddleware,
  validationPipe(saleOrderCreditCheckSchema),
  saleOrderCreditCheckController,
);

saleOrderRoutes.patch(
  "/status",
  authMiddleware,
  validationPipe(updateSaleOrderStatusSchema),
  updateSaleOrderStatusController,
);

saleOrderRoutes.get("/list", authMiddleware, saleOrderListController);

saleOrderRoutes.get(
  "/:saleOrderId",
  authMiddleware,
  saleOrderDetailController,
);

export default saleOrderRoutes;
