import { Router } from "express";
import allStockRoutes from "./allStock/allStock.route.js";
import inventoryValuationRoutes from "./inventoryValuation/inventoryValuation.route.js";
import inventoryValuationSummaryRoutes from "./inventoryValuationSummary/inventoryValuationSummary.route.js";
import stockFlowRoutes from "./stockFlow/stockFlow.route.js";
import distributorStockFlowRoutes from "./distributorStockFlow/distributorStockFlow.route.js";
import storeLedgerRoutes from "./storeLedger/storeLedger.route.js";

const stockReportsRoutes = Router();

stockReportsRoutes.use("/all-stock", allStockRoutes);
/** Old path — now serves new store×product stock flow. */
stockReportsRoutes.use("/stock-flow", stockFlowRoutes);
stockReportsRoutes.use("/distributor-stock-flow", distributorStockFlowRoutes);
stockReportsRoutes.use("/store-ledger", storeLedgerRoutes);
stockReportsRoutes.use(
  "/inventory-valuation-summary",
  inventoryValuationSummaryRoutes,
);
stockReportsRoutes.use("/inventory-valuation", inventoryValuationRoutes);

export default stockReportsRoutes;
