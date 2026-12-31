import { Router } from "express";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../middleware/validation.middleware.js";
import {
  bankReceiptDetailController,
  bankReceiptListController,
  createBankReceiptController,
  postBankReceiptController,
  unpostBankReceiptController,
  updateBankReceiptController,
} from "./bankReceipt.controller.js";
import {
  createBankReceiptSchema,
  postBankReceiptSchema,
  unpostBankReceiptSchema,
  updateBankReceiptSchema,
} from "./bankReceipt.validation.js";

const bankReceiptRoutes = Router();

bankReceiptRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createBankReceiptSchema),
  createBankReceiptController,
);

bankReceiptRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateBankReceiptSchema),
  updateBankReceiptController,
);

bankReceiptRoutes.patch(
  "/post",
  authMiddleware,
  validationPipe(postBankReceiptSchema),
  postBankReceiptController,
);

bankReceiptRoutes.patch(
  "/unpost",
  authMiddleware,
  validationPipe(unpostBankReceiptSchema),
  unpostBankReceiptController,
);

bankReceiptRoutes.get("/list", authMiddleware, bankReceiptListController);

bankReceiptRoutes.get(
  "/:bankReceiptId",
  authMiddleware,
  bankReceiptDetailController,
);

export default bankReceiptRoutes;
