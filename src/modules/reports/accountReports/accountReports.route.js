import { Router } from "express";
import accountActivityRoutes from "./accountActivity/accountActivity.route.js";
import accountSummaryRoutes from "./accountSummary/accountSummary.route.js";
import periodActivityRoutes from "./periodActivity/periodActivity.route.js";
import periodExpenseRoutes from "./periodExpense/periodExpense.route.js";
import periodExpenseRevenueRoutes from "./periodExpenseRevenue/periodExpenseRevenue.route.js";
import bookerAttendanceRoutes from "./bookerAttendance/bookerAttendance.route.js";
import bookerWiseLedgerRoutes from "./bookerWiseLedger/bookerWiseLedger.route.js";
import orderBookerWiseInvoiceRoutes from "./orderBookerWiseInvoice/orderBookerWiseInvoice.route.js";
import chequeTransactionRoutes from "./chequeTransaction/chequeTransaction.route.js";
import clientAgingLedgerRoutes from "./clientAgingLedger/clientAgingLedger.route.js";
import imbalanceVouchersRoutes from "./imbalanceVouchers/imbalanceVouchers.route.js";
import knockoffRemainingRoutes from "./knockoffRemaining/knockoffRemaining.route.js";
import clientLedgerRoutes from "./clientLedger/clientLedger.route.js";
import generalLedgerRoutes from "./generalLedger/generalLedger.route.js";
import employeeLedgerRoutes from "./employeeLedger/employeeLedger.route.js";
import investmentReportBetweenRoutes from "./investmentReportBetween/investmentReportBetween.route.js";
import paymentRealizeRoutes from "./paymentRealize/paymentRealize.route.js";
import sundryDebtorBalanceRoutes from "./sundryDebtorBalance/sundryDebtorBalance.route.js";
import trialBalanceRoutes from "./trialBalance/trialBalance.route.js";
import cashBookRoutes from "./cashBook/cashBook.route.js";
import reconciliationRoutes from "./reconciliation/reconciliation.route.js";
import taxReportRoutes from "./taxReport/taxReport.route.js";
import transporterLedgerRoutes from "./transporterLedger/transporterLedger.route.js";
import vendorWiseClientLedgerRoutes from "./vendorWiseClientLedger/vendorWiseClientLedger.route.js";
import storeWiseClientLedgerRoutes from "./storeWiseClientLedger/storeWiseClientLedger.route.js";
import logReportRoutes from "./logReport/logReport.route.js";
import voucherInvoiceRefRoutes from "./voucherInvoiceRef/voucherInvoiceRef.route.js";

const accountReportsRoutes = Router();

accountReportsRoutes.use("/client-ledger", clientLedgerRoutes);
accountReportsRoutes.use("/client-aging-ledger", clientAgingLedgerRoutes);
accountReportsRoutes.use("/general-ledger", generalLedgerRoutes);
accountReportsRoutes.use("/employee-ledger", employeeLedgerRoutes);
accountReportsRoutes.use("/trial-balance", trialBalanceRoutes);
accountReportsRoutes.use(
  "/investment-report-between",
  investmentReportBetweenRoutes,
);
accountReportsRoutes.use("/voucher-invoice-ref", voucherInvoiceRefRoutes);
accountReportsRoutes.use("/sundry-debtor-balance", sundryDebtorBalanceRoutes);
accountReportsRoutes.use("/payment-realize", paymentRealizeRoutes);
accountReportsRoutes.use("/booker-wise-ledger", bookerWiseLedgerRoutes);
accountReportsRoutes.use(
  "/order-booker-wise-invoice",
  orderBookerWiseInvoiceRoutes,
);
accountReportsRoutes.use("/tax-report", taxReportRoutes);
accountReportsRoutes.use("/cash-book", cashBookRoutes);
accountReportsRoutes.use("/reconciliation", reconciliationRoutes);
accountReportsRoutes.use("/transporter-ledger", transporterLedgerRoutes);
accountReportsRoutes.use(
  "/vendor-wise-client-ledger",
  vendorWiseClientLedgerRoutes,
);
accountReportsRoutes.use(
  "/store-wise-client-ledger",
  storeWiseClientLedgerRoutes,
);
accountReportsRoutes.use("/log-report", logReportRoutes);
accountReportsRoutes.use("/cheque-transaction", chequeTransactionRoutes);
accountReportsRoutes.use("/knockoff-remaining", knockoffRemainingRoutes);
accountReportsRoutes.use("/imbalance-vouchers", imbalanceVouchersRoutes);
accountReportsRoutes.use("/account-summary", accountSummaryRoutes);
accountReportsRoutes.use("/account-activity", accountActivityRoutes);
accountReportsRoutes.use("/period-activity", periodActivityRoutes);
accountReportsRoutes.use("/period-expense", periodExpenseRoutes);
accountReportsRoutes.use("/period-expense-revenue", periodExpenseRevenueRoutes);
accountReportsRoutes.use("/booker-attendance", bookerAttendanceRoutes);

export default accountReportsRoutes;
