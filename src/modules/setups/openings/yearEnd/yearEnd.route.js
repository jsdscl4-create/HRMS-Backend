import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import {
  queryValidationPipe,
  validationPipe,
} from "../../../../middleware/validation.middleware.js";
import {
  yearEndCommitController,
  yearEndPreviewController,
  yearEndYearsController,
} from "./yearEnd.controller.js";
import {
  yearEndCommitBodySchema,
  yearEndPreviewQuerySchema,
} from "./yearEnd.validation.js";

const yearEndRoutes = Router();

yearEndRoutes.get("/years", authMiddleware, yearEndYearsController);

yearEndRoutes.get(
  "/preview",
  authMiddleware,
  queryValidationPipe(yearEndPreviewQuerySchema),
  yearEndPreviewController,
);

yearEndRoutes.post(
  "/commit",
  authMiddleware,
  validationPipe(yearEndCommitBodySchema),
  yearEndCommitController,
);

export default yearEndRoutes;
