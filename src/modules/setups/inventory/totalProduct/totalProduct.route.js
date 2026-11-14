import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import {
  totalProductByStoreController,
  totalProductListController,
  totalProductUpdateRateController,
} from "./totalProduct.controller.js";
import { updateTotalProductRateSchema } from "./totalProduct.validation.js";

const totalProductRoutes = Router();

// Legacy-compatible TotalProduct reads
totalProductRoutes.get("/", authMiddleware, totalProductListController);
totalProductRoutes.get("/list", authMiddleware, totalProductListController);
// Legacy path: GET /TotalProduct/byStore/:Store  (comma-separated store ids)
totalProductRoutes.get(
  "/byStore/:Store",
  authMiddleware,
  totalProductByStoreController,
);
totalProductRoutes.put(
  "/updateRate",
  authMiddleware,
  validationPipe(updateTotalProductRateSchema),
  totalProductUpdateRateController,
);

export default totalProductRoutes;
