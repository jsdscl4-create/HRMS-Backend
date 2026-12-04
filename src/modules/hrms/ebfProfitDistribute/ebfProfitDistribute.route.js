import { Router } from "express";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import {
  queryValidationPipe,
  validationPipe,
} from "../../../middleware/validation.middleware.js";
import {
  createEbfProfitJvController,
  divideEbfProfitDistributeController,
  previewEbfProfitDistributeController,
} from "./ebfProfitDistribute.controller.js";
import {
  createEbfProfitJvSchema,
  divideEbfProfitSchema,
  previewEbfProfitSchema,
} from "./ebfProfitDistribute.validation.js";

const ebfProfitDistributeRoutes = Router();

ebfProfitDistributeRoutes.get(
  "/preview",
  authMiddleware,
  queryValidationPipe(previewEbfProfitSchema),
  previewEbfProfitDistributeController,
);

ebfProfitDistributeRoutes.post(
  "/divide",
  authMiddleware,
  validationPipe(divideEbfProfitSchema),
  divideEbfProfitDistributeController,
);

ebfProfitDistributeRoutes.post(
  "/create-jv",
  authMiddleware,
  validationPipe(createEbfProfitJvSchema),
  createEbfProfitJvController,
);

export default ebfProfitDistributeRoutes;
