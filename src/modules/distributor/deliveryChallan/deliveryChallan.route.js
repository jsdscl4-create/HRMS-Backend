import { Router } from "express";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../middleware/validation.middleware.js";
import {
  cancelDeliveryChallanController,
  createDeliveryChallanController,
  deleteDeliveryChallanController,
  deliveryChallanDeliveredByDistributorController,
  deliveryChallanDetailController,
  deliveryChallanListController,
  openOrdersForDeliveryController,
  stockForDeliveryController,
  updateDeliveryChallanBiltyController,
  sendDeliveryChallanToSndController,
} from "./deliveryChallan.controller.js";
import {
  cancelDeliveryChallanSchema,
  createDeliveryChallanSchema,
  deleteDeliveryChallanSchema,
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

deliveryChallanRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deleteDeliveryChallanSchema),
  deleteDeliveryChallanController,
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
  "/stock",
  authMiddleware,
  stockForDeliveryController,
);

deliveryChallanRoutes.get(
  "/delivered/:distributorId",
  authMiddleware,
  deliveryChallanDeliveredByDistributorController,
);

deliveryChallanRoutes.put(
  "/send-to-snd/:deliveryChallanId",
  authMiddleware,
  sendDeliveryChallanToSndController,
);

deliveryChallanRoutes.get(
  "/:deliveryChallanId",
  authMiddleware,
  deliveryChallanDetailController,
);

export default deliveryChallanRoutes;
