import { Router } from "express";
import bookerWiseLedgerRoutes from "./bookerWiseLedger/bookerWiseLedger.route.js";
import clientAgingLedgerRoutes from "./clientAgingLedger/clientAgingLedger.route.js";
import clientLedgerRoutes from "./clientLedger/clientLedger.route.js";
import generalLedgerRoutes from "./generalLedger/generalLedger.route.js";
import paymentRealizeRoutes from "./paymentRealize/paymentRealize.route.js";
import sundryDebtorBalanceRoutes from "./sundryDebtorBalance/sundryDebtorBalance.route.js";
import voucherInvoiceRefRoutes from "./voucherInvoiceRef/voucherInvoiceRef.route.js";

const accountReportsRoutes = Router();

accountReportsRoutes.use("/client-ledger", clientLedgerRoutes);
accountReportsRoutes.use("/client-aging-ledger", clientAgingLedgerRoutes);
accountReportsRoutes.use("/general-ledger", generalLedgerRoutes);
accountReportsRoutes.use("/voucher-invoice-ref", voucherInvoiceRefRoutes);
accountReportsRoutes.use("/sundry-debtor-balance", sundryDebtorBalanceRoutes);
accountReportsRoutes.use("/payment-realize", paymentRealizeRoutes);
accountReportsRoutes.use("/booker-wise-ledger", bookerWiseLedgerRoutes);

export default accountReportsRoutes;
