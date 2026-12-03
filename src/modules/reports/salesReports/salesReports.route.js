import { Router } from "express";
import dailySalesRoutes from "./dailySales/dailySales.route.js";
import dailySalesReportRoutes from "./dailySalesReport/dailySalesReport.route.js";
import dcReportRoutes from "./dcReport/dcReport.route.js";
import orderReportRoutes from "./orderReport/orderReport.route.js";
import invoiceAgingRoutes from "./invoiceAging/invoiceAging.route.js";
import invoicePaymentAgingRoutes from "./invoicePaymentAging/invoicePaymentAging.route.js";
import saleInvoiceSummaryRoutes from "./saleInvoiceSummary/saleInvoiceSummary.route.js";
import orderBookerAchievementRoutes from "./orderBookerAchievement/orderBookerAchievement.route.js";
import salesDumpRoutes from "./salesDump/salesDump.route.js";
import salesDumpWithCostRoutes from "./salesDumpWithCost/salesDumpWithCost.route.js";
import visitReportRoutes from "./visitReport/visitReport.route.js";

const salesReportsRoutes = Router();

salesReportsRoutes.use("/sale-invoice-summary", saleInvoiceSummaryRoutes);
salesReportsRoutes.use("/daily-sales-report", dailySalesReportRoutes);
salesReportsRoutes.use("/dc-report", dcReportRoutes);
salesReportsRoutes.use("/order-report", orderReportRoutes);
salesReportsRoutes.use("/visit-report", visitReportRoutes);
salesReportsRoutes.use("/invoice-aging", invoiceAgingRoutes);
salesReportsRoutes.use("/invoice-payment-aging", invoicePaymentAgingRoutes);
salesReportsRoutes.use("/daily-sales", dailySalesRoutes);
salesReportsRoutes.use("/sales-dump", salesDumpRoutes);
salesReportsRoutes.use("/sales-dump-with-cost", salesDumpWithCostRoutes);
salesReportsRoutes.use("/order-booker-achievement", orderBookerAchievementRoutes);

export default salesReportsRoutes;
