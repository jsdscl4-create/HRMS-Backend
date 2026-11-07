import { Router } from "express";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../middleware/validation.middleware.js";
import {
  cancelDeliveryChallanController,
  createDeliveryChallanController,
  deliveryChallanDetailController,
  deliveryChallanListController,
  openOrdersForDeliveryController,
  updateDeliveryChallanBiltyController,
} from "./deliveryChallan.controller.js";
import {
  cancelDeliveryChallanSchema,
  createDeliveryChallanSchema,
  updateDeliveryChallanBiltySchema,
} from "./deliveryChallan.validation.js";

const deliveryChallanRoutes = Router();

deliveryChallanRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createDeliveryChallanSchema),
  createDeliveryChallanController,
);

deliveryChallanRoutes.patch(
  "/bilty",
  authMiddleware,
  validationPipe(updateDeliveryChallanBiltySchema),
  updateDeliveryChallanBiltyController,
);

deliveryChallanRoutes.patch(
  "/cancel",
  authMiddleware,
  validationPipe(cancelDeliveryChallanSchema),
  cancelDeliveryChallanController,
);

deliveryChallanRoutes.get(
  "/list",
  authMiddleware,
  deliveryChallanListController,
);

deliveryChallanRoutes.get(
  "/open-orders/:distributorId",
  authMiddleware,
  openOrdersForDeliveryController,
);

deliveryChallanRoutes.get(
  "/:deliveryChallanId",
  authMiddleware,
  deliveryChallanDetailController,
);

export default deliveryChallanRoutes;
