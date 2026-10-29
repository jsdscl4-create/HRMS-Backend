import { Router } from "express";
import clientLedgerRoutes from "./clientLedger/clientLedger.route.js";

const accountReportsRoutes = Router();

accountReportsRoutes.use("/client-ledger", clientLedgerRoutes);

export default accountReportsRoutes;
