import { Router } from "express";
import accountReportsRoutes from "./accountReports/accountReports.route.js";
import bookerWiseLedgerRoutes from "./accountReports/bookerWiseLedger/bookerWiseLedger.route.js";
import chequeTransactionRoutes from "./accountReports/chequeTransaction/chequeTransaction.route.js";
import accountActivityRoutes from "./accountReports/accountActivity/accountActivity.route.js";
import accountSummaryRoutes from "./accountReports/accountSummary/accountSummary.route.js";
import knockoffRemainingRoutes from "./accountReports/knockoffRemaining/knockoffRemaining.route.js";
import paymentRealizeRoutes from "./accountReports/paymentRealize/paymentRealize.route.js";
import sundryDebtorBalanceRoutes from "./accountReports/sundryDebtorBalance/sundryDebtorBalance.route.js";
import purchaseReportsRoutes from "./purchaseReports/purchaseReports.route.js";
import rcReportRoutes from "./rcReport/rcReport.route.js";
import orderBookerAchievementRoutes from "./salesReports/orderBookerAchievement/orderBookerAchievement.route.js";
import salesReportsRoutes from "./salesReports/salesReports.route.js";
import stockReportsRoutes from "./stockReports/stockReports.route.js";

const reportsRoutes = Router();

reportsRoutes.use("/stock-reports", stockReportsRoutes);
reportsRoutes.use("/account-reports", accountReportsRoutes);
reportsRoutes.use("/purchase-reports", purchaseReportsRoutes);
reportsRoutes.use("/sales-reports", salesReportsRoutes);
reportsRoutes.use("/rc-report", rcReportRoutes);
reportsRoutes.use("/sundry-debtor-balance", sundryDebtorBalanceRoutes);
reportsRoutes.use("/order-booker-achievement", orderBookerAchievementRoutes);
reportsRoutes.use("/payment-realize", paymentRealizeRoutes);
reportsRoutes.use("/booker-wise-ledger", bookerWiseLedgerRoutes);
reportsRoutes.use("/cheque-transaction", chequeTransactionRoutes);
reportsRoutes.use("/knockoff-remaining", knockoffRemainingRoutes);
reportsRoutes.use("/account-summary", accountSummaryRoutes);
reportsRoutes.use("/account-activity", accountActivityRoutes);

export default reportsRoutes;
