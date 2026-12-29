import { Router } from "express";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../middleware/validation.middleware.js";
import {
  createJournalVoucherController,
  journalVoucherDetailController,
  journalVoucherListController,
  postJournalVoucherController,
  unpostJournalVoucherController,
  updateJournalVoucherController,
} from "./journalVoucher.controller.js";
import {
  createJournalVoucherSchema,
  postJournalVoucherSchema,
  unpostJournalVoucherSchema,
  updateJournalVoucherSchema,
} from "./journalVoucher.validation.js";

const journalVoucherRoutes = Router();

journalVoucherRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createJournalVoucherSchema),
  createJournalVoucherController,
);

journalVoucherRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateJournalVoucherSchema),
  updateJournalVoucherController,
);

journalVoucherRoutes.patch(
  "/post",
  authMiddleware,
  validationPipe(postJournalVoucherSchema),
  postJournalVoucherController,
);

journalVoucherRoutes.patch(
  "/unpost",
  authMiddleware,
  validationPipe(unpostJournalVoucherSchema),
  unpostJournalVoucherController,
);

journalVoucherRoutes.get("/list", authMiddleware, journalVoucherListController);

journalVoucherRoutes.get(
  "/:journalVoucherId",
  authMiddleware,
  journalVoucherDetailController,
);

export default journalVoucherRoutes;
