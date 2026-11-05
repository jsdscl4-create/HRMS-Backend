import { Router } from "express";
import purchaseReportRoutes from "./purchaseReport/purchaseReport.route.js";

const purchaseReportsRoutes = Router();

purchaseReportsRoutes.use("/purchase-report", purchaseReportRoutes);

export default purchaseReportsRoutes;
