import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import {
  accountOpeningDetailController,
  accountOpeningListController,
  createAccountOpeningController,
  deleteAccountOpeningController,
  saveSundryCreditorAccountOpeningController,
  updateAccountOpeningController,
} from "./accountOpening.controller.js";
import {
  createAccountOpeningSchema,
  deleteAccountOpeningSchema,
  saveSundryCreditorAccountOpeningSchema,
  updateAccountOpeningSchema,
} from "./accountOpening.validation.js";

const accountOpeningRoutes = Router();

accountOpeningRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createAccountOpeningSchema),
  createAccountOpeningController,
);

accountOpeningRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateAccountOpeningSchema),
  updateAccountOpeningController,
);

accountOpeningRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deleteAccountOpeningSchema),
  deleteAccountOpeningController,
);

accountOpeningRoutes.post(
  "/sundry-creditor",
  authMiddleware,
  validationPipe(saveSundryCreditorAccountOpeningSchema),
  saveSundryCreditorAccountOpeningController,
);

accountOpeningRoutes.get("/list", authMiddleware, accountOpeningListController);

accountOpeningRoutes.get(
  "/:id",
  authMiddleware,
  accountOpeningDetailController,
);

export default accountOpeningRoutes;
