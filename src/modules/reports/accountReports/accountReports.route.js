import { Router } from "express";
import clientAgingLedgerRoutes from "./clientAgingLedger/clientAgingLedger.route.js";
import clientLedgerRoutes from "./clientLedger/clientLedger.route.js";

const accountReportsRoutes = Router();

accountReportsRoutes.use("/client-ledger", clientLedgerRoutes);
accountReportsRoutes.use("/client-aging-ledger", clientAgingLedgerRoutes);

export default accountReportsRoutes;
