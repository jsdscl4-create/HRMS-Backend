import { Router } from "express";
import bookerWiseLedgerRoutes from "./bookerWiseLedger/bookerWiseLedger.route.js";
import chequeTransactionRoutes from "./chequeTransaction/chequeTransaction.route.js";
import clientAgingLedgerRoutes from "./clientAgingLedger/clientAgingLedger.route.js";
import clientLedgerRoutes from "./clientLedger/clientLedger.route.js";
import paymentRealizeRoutes from "./paymentRealize/paymentRealize.route.js";
import sundryDebtorBalanceRoutes from "./sundryDebtorBalance/sundryDebtorBalance.route.js";
import voucherInvoiceRefRoutes from "./voucherInvoiceRef/voucherInvoiceRef.route.js";

const accountReportsRoutes = Router();

accountReportsRoutes.use("/client-ledger", clientLedgerRoutes);
accountReportsRoutes.use("/client-aging-ledger", clientAgingLedgerRoutes);
accountReportsRoutes.use("/voucher-invoice-ref", voucherInvoiceRefRoutes);
accountReportsRoutes.use("/sundry-debtor-balance", sundryDebtorBalanceRoutes);
accountReportsRoutes.use("/payment-realize", paymentRealizeRoutes);
accountReportsRoutes.use("/booker-wise-ledger", bookerWiseLedgerRoutes);
accountReportsRoutes.use("/cheque-transaction", chequeTransactionRoutes);

export default accountReportsRoutes;
