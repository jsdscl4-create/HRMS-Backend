import { Router } from "express";
import accountReportsRoutes from "./accountReports/accountReports.route.js";
import purchaseReportsRoutes from "./purchaseReports/purchaseReports.route.js";
import stockReportsRoutes from "./stockReports/stockReports.route.js";

const reportsRoutes = Router();

reportsRoutes.use("/stock-reports", stockReportsRoutes);
reportsRoutes.use("/account-reports", accountReportsRoutes);
reportsRoutes.use("/purchase-reports", purchaseReportsRoutes);

export default reportsRoutes;
