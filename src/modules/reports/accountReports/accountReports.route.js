import { Router } from "express";
import clientAgingLedgerRoutes from "./clientAgingLedger/clientAgingLedger.route.js";
import clientLedgerRoutes from "./clientLedger/clientLedger.route.js";
import sundryDebtorBalanceRoutes from "./sundryDebtorBalance/sundryDebtorBalance.route.js";
import voucherInvoiceRefRoutes from "./voucherInvoiceRef/voucherInvoiceRef.route.js";

const accountReportsRoutes = Router();

accountReportsRoutes.use("/client-ledger", clientLedgerRoutes);
accountReportsRoutes.use("/client-aging-ledger", clientAgingLedgerRoutes);
accountReportsRoutes.use("/voucher-invoice-ref", voucherInvoiceRefRoutes);
accountReportsRoutes.use("/sundry-debtor-balance", sundryDebtorBalanceRoutes);

export default accountReportsRoutes;
