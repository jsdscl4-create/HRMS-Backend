import { Router } from "express";
import allStockRoutes from "./allStock/allStock.route.js";
import stockFlowRoutes from "./stockFlow/stockFlow.route.js";

const stockReportsRoutes = Router();

stockReportsRoutes.use("/all-stock", allStockRoutes);
stockReportsRoutes.use("/stock-flow", stockFlowRoutes);

export default stockReportsRoutes;
