import { Router } from "express";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../middleware/validation.middleware.js";
import {
  cashReceiptDetailController,
  cashReceiptListController,
  createCashReceiptController,
  deleteCashReceiptController,
  updateCashReceiptController,
} from "./cashReceipt.controller.js";
import {
  createCashReceiptSchema,
  deleteCashReceiptSchema,
  updateCashReceiptSchema,
} from "./cashReceipt.validation.js";

const cashReceiptRoutes = Router();

cashReceiptRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createCashReceiptSchema),
  createCashReceiptController,
);

cashReceiptRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateCashReceiptSchema),
  updateCashReceiptController,
);

cashReceiptRoutes.delete(
  "/delete",
  authMiddleware,
  validationPipe(deleteCashReceiptSchema),
  deleteCashReceiptController,
);

cashReceiptRoutes.get("/list", authMiddleware, cashReceiptListController);

cashReceiptRoutes.get(
  "/:cashReceiptId",
  authMiddleware,
  cashReceiptDetailController,
);

export default cashReceiptRoutes;
