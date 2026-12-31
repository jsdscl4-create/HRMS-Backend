import { Router } from "express";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../middleware/validation.middleware.js";
import {
  bankPaymentDetailController,
  bankPaymentListController,
  createBankPaymentController,
  deleteBankPaymentController,
  postBankPaymentController,
  unpostBankPaymentController,
  updateBankPaymentController,
} from "./bankPayment.controller.js";
import {
  createBankPaymentSchema,
  deleteBankPaymentSchema,
  postBankPaymentSchema,
  unpostBankPaymentSchema,
  updateBankPaymentSchema,
} from "./bankPayment.validation.js";

const bankPaymentRoutes = Router();

bankPaymentRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createBankPaymentSchema),
  createBankPaymentController,
);

bankPaymentRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateBankPaymentSchema),
  updateBankPaymentController,
);

bankPaymentRoutes.delete(
  "/delete",
  authMiddleware,
  validationPipe(deleteBankPaymentSchema),
  deleteBankPaymentController,
);

bankPaymentRoutes.patch(
  "/post",
  authMiddleware,
  validationPipe(postBankPaymentSchema),
  postBankPaymentController,
);

bankPaymentRoutes.patch(
  "/unpost",
  authMiddleware,
  validationPipe(unpostBankPaymentSchema),
  unpostBankPaymentController,
);

bankPaymentRoutes.get("/list", authMiddleware, bankPaymentListController);

bankPaymentRoutes.get(
  "/:bankPaymentId",
  authMiddleware,
  bankPaymentDetailController,
);

export default bankPaymentRoutes;
