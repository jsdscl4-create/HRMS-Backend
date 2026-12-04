import { Router } from "express";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import {
  createOrderBookerTargetController,
  deleteOrderBookerTargetController,
  getTargetByMonthController,
  orderBookerTargetDetailController,
  orderBookerTargetListController,
  updateOrderBookerTargetController,
} from "./orderBookerTarget.controller.js";

const orderBookerTargetRoutes = Router();

orderBookerTargetRoutes.post(
  "/create",
  authMiddleware,
  createOrderBookerTargetController,
);

orderBookerTargetRoutes.get(
  "/list",
  authMiddleware,
  orderBookerTargetListController,
);

orderBookerTargetRoutes.get(
  "/getTagetByMonth/:Month",
  authMiddleware,
  getTargetByMonthController,
);

orderBookerTargetRoutes.get(
  "/:id",
  authMiddleware,
  orderBookerTargetDetailController,
);

orderBookerTargetRoutes.put(
  "/updateTarget/:id",
  authMiddleware,
  updateOrderBookerTargetController,
);

orderBookerTargetRoutes.delete(
  "/deleteTarget/:id",
  authMiddleware,
  deleteOrderBookerTargetController,
);

export default orderBookerTargetRoutes;
