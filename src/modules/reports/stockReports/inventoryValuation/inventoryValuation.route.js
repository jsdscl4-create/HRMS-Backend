import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import { inventoryValuationController } from "./inventoryValuation.controller.js";
import { inventoryValuationSchema } from "./inventoryValuation.validation.js";

const inventoryValuationRoutes = Router();

inventoryValuationRoutes.post(
  "/",
  authMiddleware,
  validationPipe(inventoryValuationSchema),
  inventoryValuationController,
);

export default inventoryValuationRoutes;
