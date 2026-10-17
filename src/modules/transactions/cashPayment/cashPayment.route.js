import { Router } from "express";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../middleware/validation.middleware.js";
import {
  cashPaymentDetailController,
  cashPaymentListController,
  createCashPaymentController,
  deleteCashPaymentController,
  updateCashPaymentController,
} from "./cashPayment.controller.js";
import {
  createCashPaymentSchema,
  deleteCashPaymentSchema,
  updateCashPaymentSchema,
} from "./cashPayment.validation.js";

const cashPaymentRoutes = Router();

cashPaymentRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createCashPaymentSchema),
  createCashPaymentController,
);

cashPaymentRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateCashPaymentSchema),
  updateCashPaymentController,
);

cashPaymentRoutes.delete(
  "/delete",
  authMiddleware,
  validationPipe(deleteCashPaymentSchema),
  deleteCashPaymentController,
);

cashPaymentRoutes.get("/list", authMiddleware, cashPaymentListController);

cashPaymentRoutes.get(
  "/:cashPaymentId",
  authMiddleware,
  cashPaymentDetailController,
);

export default cashPaymentRoutes;
