import { Router } from "express";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../middleware/validation.middleware.js";
import { createPurchaseReturnController } from "./purchaseReturn.controller.js";
import { createPurchaseReturnSchema } from "./purchaseReturn.validation.js";

const purchaseReturnRoutes = Router();

purchaseReturnRoutes.post(
  "/create",
  authMiddleware,
  validationPipe(createPurchaseReturnSchema),
  createPurchaseReturnController,
);

export default purchaseReturnRoutes;
