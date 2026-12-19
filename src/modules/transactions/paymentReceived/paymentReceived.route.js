import { Router } from "express";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../middleware/validation.middleware.js";
import {
  createPaymentReceivedController,
  paymentReceivedDetailController,
  paymentReceivedListController,
  postPaymentReceivedVoucherController,
  unpostPaymentReceivedVoucherController,
} from "./paymentReceived.controller.js";
import {
  createPaymentReceivedSchema,
  postPaymentReceivedVoucherSchema,
  unpostPaymentReceivedVoucherSchema,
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

paymentReceivedRoutes.get("/list", authMiddleware, paymentReceivedListController);

paymentReceivedRoutes.get(
  "/:paymentReceivedId",
  authMiddleware,
  paymentReceivedDetailController,
);

export default paymentReceivedRoutes;
