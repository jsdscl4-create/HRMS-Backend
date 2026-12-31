import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import {
  queryValidationPipe,
  validationPipe,
} from "../../../../middleware/validation.middleware.js";
import {
  knockoffRemainingExportController,
  knockoffRemainingLookupsController,
  knockoffRemainingQueryController,
} from "./knockoffRemaining.controller.js";
import {
  knockoffRemainingExportSchema,
  knockoffRemainingQuerySchema,
} from "./knockoffRemaining.validation.js";

const knockoffRemainingRoutes = Router();

knockoffRemainingRoutes.get(
  "/lookups",
  authMiddleware,
  knockoffRemainingLookupsController,
);

knockoffRemainingRoutes.post(
  "/query",
  authMiddleware,
  validationPipe(knockoffRemainingQuerySchema),
  knockoffRemainingQueryController,
);

knockoffRemainingRoutes.get(
  "/export",
  authMiddleware,
  queryValidationPipe(knockoffRemainingExportSchema),
  knockoffRemainingExportController,
);

export default knockoffRemainingRoutes;
