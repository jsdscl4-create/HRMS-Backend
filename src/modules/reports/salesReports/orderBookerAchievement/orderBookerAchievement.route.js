import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import {
  queryValidationPipe,
  validationPipe,
} from "../../../../middleware/validation.middleware.js";
import {
  orderBookerAchievementExportController,
  orderBookerAchievementQueryController,
} from "./orderBookerAchievement.controller.js";
import {
  orderBookerAchievementExportSchema,
  orderBookerAchievementQuerySchema,
} from "./orderBookerAchievement.validation.js";

const orderBookerAchievementRoutes = Router();

orderBookerAchievementRoutes.post(
  "/query",
  authMiddleware,
  validationPipe(orderBookerAchievementQuerySchema),
  orderBookerAchievementQueryController,
);

orderBookerAchievementRoutes.get(
  "/export",
  authMiddleware,
  queryValidationPipe(orderBookerAchievementExportSchema),
  orderBookerAchievementExportController,
);

export default orderBookerAchievementRoutes;
