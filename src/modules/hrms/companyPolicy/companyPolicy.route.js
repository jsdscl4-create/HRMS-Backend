import { Router } from "express";
import {
  fetchCompanyPolicyController,
  updateCompanyPolicyController,
} from "./companyPolicy.controller.js";
import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { updateCompanyPolicySchema } from "./companyPolicy.validation.js";
import { validationPipe } from "../../../middleware/validation.middleware.js";

const companyPolicyRoutes = Router();

companyPolicyRoutes.get(
  "/fetch",
  authMiddleware,
  fetchCompanyPolicyController,
);

companyPolicyRoutes.patch(
  "/update",
  authMiddleware,
  validationPipe(updateCompanyPolicySchema),
  updateCompanyPolicyController,
);

export default companyPolicyRoutes;
