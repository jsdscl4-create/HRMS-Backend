import { Router } from "express";
import accountReportsRoutes from "./accountReports/accountReports.route.js";
import stockReportsRoutes from "./stockReports/stockReports.route.js";

const reportsRoutes = Router();

reportsRoutes.use("/stock-reports", stockReportsRoutes);
reportsRoutes.use("/account-reports", accountReportsRoutes);

export default reportsRoutes;
