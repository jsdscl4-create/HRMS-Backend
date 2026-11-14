import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { allStockReportController } from "./allStock.controller.js";

const allStockRoutes = Router();

allStockRoutes.get("/", authMiddleware, allStockReportController);

export default allStockRoutes;
