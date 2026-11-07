import { Router } from "express";
import saleInvoiceSummaryRoutes from "./saleInvoiceSummary/saleInvoiceSummary.route.js";

const salesReportsRoutes = Router();

salesReportsRoutes.use("/sale-invoice-summary", saleInvoiceSummaryRoutes);

export default salesReportsRoutes;
