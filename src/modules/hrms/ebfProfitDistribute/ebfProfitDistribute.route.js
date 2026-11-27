import { Router } from "express";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import {
  queryValidationPipe,
  validationPipe,
} from "../../../middleware/validation.middleware.js";
import {
  divideEbfProfitDistributeController,
  previewEbfProfitDistributeController,
} from "./ebfProfitDistribute.controller.js";
import {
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

export default ebfProfitDistributeRoutes;
