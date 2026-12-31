import { Router } from "express";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../middleware/validation.middleware.js";
import {
  cashReceiptDetailController,
  cashReceiptListController,
  createCashReceiptController,
  deleteCashReceiptController,
  postCashReceiptController,
  unpostCashReceiptController,
  updateCashReceiptController,
} from "./cashReceipt.controller.js";
import {
  createCashReceiptSchema,
  deleteCashReceiptSchema,
  postCashReceiptSchema,
  unpostCashReceiptSchema,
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

cashReceiptRoutes.patch(
  "/post",
  authMiddleware,
  validationPipe(postCashReceiptSchema),
  postCashReceiptController,
);

cashReceiptRoutes.patch(
  "/unpost",
  authMiddleware,
  validationPipe(unpostCashReceiptSchema),
  unpostCashReceiptController,
);

cashReceiptRoutes.get("/list", authMiddleware, cashReceiptListController);

cashReceiptRoutes.get(
  "/:cashReceiptId",
  authMiddleware,
  cashReceiptDetailController,
);

export default cashReceiptRoutes;
