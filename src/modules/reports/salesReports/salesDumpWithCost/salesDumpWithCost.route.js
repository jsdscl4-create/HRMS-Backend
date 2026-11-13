import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import {
  queryValidationPipe,
  validationPipe,
} from "../../../../middleware/validation.middleware.js";
import {
  salesDumpExportSchema,
  salesDumpQuerySchema,
} from "../salesDump/salesDump.validation.js";
import {
  salesDumpWithCostExportController,
  salesDumpWithCostLookupsController,
  salesDumpWithCostQueryController,
} from "./salesDumpWithCost.controller.js";

const salesDumpWithCostRoutes = Router();

salesDumpWithCostRoutes.get(
  "/lookups",
  authMiddleware,
  salesDumpWithCostLookupsController,
);

// Same filters as Sales Dump, so the same validation.
salesDumpWithCostRoutes.post(
  "/query",
  authMiddleware,
  validationPipe(salesDumpQuerySchema),
  salesDumpWithCostQueryController,
);

salesDumpWithCostRoutes.get(
  "/export",
  authMiddleware,
  queryValidationPipe(salesDumpExportSchema),
  salesDumpWithCostExportController,
);

export default salesDumpWithCostRoutes;
