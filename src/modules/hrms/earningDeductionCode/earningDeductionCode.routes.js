import { Router } from "express";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../middleware/validation.middleware.js";
import {
  createEarningDeductionCodeSchema,
  deleteEarningDeductionCodeSchema,
  updateEarningDeductionCodeSchema,
} from "./earningDeductionCode.validation.js";
import {
  createEarningDeductionCodeController,
  deleteEarningDeductionCodeController,
  earningDeductionCodeListController,
  updateEarningDeductionCodeController,
} from "./earningDeductionCode.controller.js";

const earningDeductionCodeRoutes = Router();

earningDeductionCodeRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createEarningDeductionCodeSchema),
  createEarningDeductionCodeController,
);

earningDeductionCodeRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateEarningDeductionCodeSchema),
  updateEarningDeductionCodeController,
);

earningDeductionCodeRoutes.patch(
  "/delete",
  authMiddleware,
  validationPipe(deleteEarningDeductionCodeSchema),
  deleteEarningDeductionCodeController,
);
earningDeductionCodeRoutes.get(
  "/list",
  authMiddleware,
  earningDeductionCodeListController,
);

export default earningDeductionCodeRoutes;
