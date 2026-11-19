import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import {
  queryValidationPipe,
  validationPipe,
} from "../../../../middleware/validation.middleware.js";
import {
  bookerWiseLedgerExportController,
  bookerWiseLedgerQueryController,
} from "./bookerWiseLedger.controller.js";
import {
  bookerWiseLedgerExportSchema,
  bookerWiseLedgerQuerySchema,
} from "./bookerWiseLedger.validation.js";

const bookerWiseLedgerRoutes = Router();

bookerWiseLedgerRoutes.post(
  "/query",
  authMiddleware,
  validationPipe(bookerWiseLedgerQuerySchema),
  bookerWiseLedgerQueryController,
);

bookerWiseLedgerRoutes.get(
  "/export",
  authMiddleware,
  queryValidationPipe(bookerWiseLedgerExportSchema),
  bookerWiseLedgerExportController,
);

export default bookerWiseLedgerRoutes;
