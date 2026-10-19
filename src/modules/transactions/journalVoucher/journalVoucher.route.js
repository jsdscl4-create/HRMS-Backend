import { Router } from "express";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../middleware/validation.middleware.js";
import {
  createJournalVoucherController,
  journalVoucherDetailController,
  journalVoucherListController,
  updateJournalVoucherController,
} from "./journalVoucher.controller.js";
import {
  createJournalVoucherSchema,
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

journalVoucherRoutes.get("/list", authMiddleware, journalVoucherListController);

journalVoucherRoutes.get(
  "/:journalVoucherId",
  authMiddleware,
  journalVoucherDetailController,
);

export default journalVoucherRoutes;
