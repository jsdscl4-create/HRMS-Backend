import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import {
  queryValidationPipe,
  validationPipe,
} from "../../../../middleware/validation.middleware.js";
import {
  salesDumpExportController,
  salesDumpLookupsController,
  salesDumpQueryController,
} from "./salesDump.controller.js";
import {
  salesDumpExportSchema,
  salesDumpQuerySchema,
} from "./salesDump.validation.js";

const salesDumpRoutes = Router();

salesDumpRoutes.get("/lookups", authMiddleware, salesDumpLookupsController);

salesDumpRoutes.post(
  "/query",
  authMiddleware,
  validationPipe(salesDumpQuerySchema),
  salesDumpQueryController,
);

salesDumpRoutes.get(
  "/export",
  authMiddleware,
  queryValidationPipe(salesDumpExportSchema),
  salesDumpExportController,
);

export default salesDumpRoutes;
