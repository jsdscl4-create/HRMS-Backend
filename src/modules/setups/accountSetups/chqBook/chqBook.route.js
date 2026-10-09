import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import {
  addChqBookChequesController,
  chqBookListController,
  createChqBookController,
  deleteChqBookController,
  lastChqBookController,
  openChqBookListController,
  updateChqBookChequeStatusController,
  updateChqBookController,
} from "./chqBook.controller.js";
import {
  addChqBookChequesSchema,
  createChqBookSchema,
  deleteChqBookSchema,
  lastChqBookSchema,
  updateChqBookChequeStatusSchema,
  updateChqBookSchema,
} from "./chqBook.validation.js";

const chqBookRoutes = Router();

chqBookRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createChqBookSchema),
  createChqBookController,
);

chqBookRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateChqBookSchema),
  updateChqBookController,
);

chqBookRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deleteChqBookSchema),
  deleteChqBookController,
);

chqBookRoutes.patch(
  "/add-cheques",
  authMiddleware,
  validationPipe(addChqBookChequesSchema),
  addChqBookChequesController,
);

chqBookRoutes.patch(
  "/cheque-status",
  authMiddleware,
  validationPipe(updateChqBookChequeStatusSchema),
  updateChqBookChequeStatusController,
);

chqBookRoutes.get("/list", authMiddleware, chqBookListController);
chqBookRoutes.get("/open", authMiddleware, openChqBookListController);
chqBookRoutes.get(
  "/last",
  authMiddleware,
  validationPipe(lastChqBookSchema),
  lastChqBookController,
);

export default chqBookRoutes;
