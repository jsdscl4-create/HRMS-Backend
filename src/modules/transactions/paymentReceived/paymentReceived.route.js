import { Router } from "express";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../middleware/validation.middleware.js";
import {
  createPaymentReceivedController,
  deletePaymentReceivedController,
  paymentReceivedDetailController,
  paymentReceivedListController,
  postPaymentReceivedVoucherController,
  unpostPaymentReceivedVoucherController,
  updatePaymentReceivedController,
} from "./paymentReceived.controller.js";
import {
  createPaymentReceivedSchema,
  deletePaymentReceivedSchema,
  postPaymentReceivedVoucherSchema,
  unpostPaymentReceivedVoucherSchema,
  updatePaymentReceivedSchema,
} from "./paymentReceived.validation.js";

const paymentReceivedRoutes = Router();

paymentReceivedRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createPaymentReceivedSchema),
  createPaymentReceivedController,
);

paymentReceivedRoutes.post(
  "/post-voucher",
  authMiddleware,
  validationPipe(postPaymentReceivedVoucherSchema),
  postPaymentReceivedVoucherController,
);

paymentReceivedRoutes.post(
  "/unpost-voucher",
  authMiddleware,
  validationPipe(unpostPaymentReceivedVoucherSchema),
  unpostPaymentReceivedVoucherController,
);

paymentReceivedRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updatePaymentReceivedSchema),
  updatePaymentReceivedController,
);

paymentReceivedRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deletePaymentReceivedSchema),
  deletePaymentReceivedController,
);

paymentReceivedRoutes.get("/list", authMiddleware, paymentReceivedListController);

paymentReceivedRoutes.get(
  "/:paymentReceivedId",
  authMiddleware,
  paymentReceivedDetailController,
);

export default paymentReceivedRoutes;
