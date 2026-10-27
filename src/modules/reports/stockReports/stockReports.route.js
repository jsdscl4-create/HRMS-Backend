import { Router } from "express";
import stockFlowRoutes from "./stockFlow/stockFlow.route.js";

const stockReportsRoutes = Router();

stockReportsRoutes.use("/stock-flow", stockFlowRoutes);

export default stockReportsRoutes;
