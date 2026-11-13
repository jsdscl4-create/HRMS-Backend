import { Router } from "express";
import dailySalesRoutes from "./dailySales/dailySales.route.js";
import dailySalesReportRoutes from "./dailySalesReport/dailySalesReport.route.js";
import saleInvoiceSummaryRoutes from "./saleInvoiceSummary/saleInvoiceSummary.route.js";

const salesReportsRoutes = Router();

salesReportsRoutes.use("/sale-invoice-summary", saleInvoiceSummaryRoutes);
salesReportsRoutes.use("/daily-sales-report", dailySalesReportRoutes);
salesReportsRoutes.use("/daily-sales", dailySalesRoutes);

export default salesReportsRoutes;
