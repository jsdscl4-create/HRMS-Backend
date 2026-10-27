import { Router } from "express";
import stockReportsRoutes from "./stockReports/stockReports.route.js";

const reportsRoutes = Router();

reportsRoutes.use("/stock-reports", stockReportsRoutes);

export default reportsRoutes;
