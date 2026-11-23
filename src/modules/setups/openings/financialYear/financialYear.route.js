import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import {
  financialYearActiveController,
  financialYearListController,
  financialYearSetActiveController,
  financialYearValidateController,
} from "./financialYear.controller.js";
import { financialYearValidateBodySchema } from "./financialYear.validation.js";

const financialYearRoutes = Router();

financialYearRoutes.get("/active", authMiddleware, financialYearActiveController);
financialYearRoutes.get("/all", authMiddleware, financialYearListController);
financialYearRoutes.put(
  "/set-active/:id",
  authMiddleware,
  financialYearSetActiveController,
);
financialYearRoutes.post(
  "/validate-date",
  authMiddleware,
  validationPipe(financialYearValidateBodySchema),
  financialYearValidateController,
);

export default financialYearRoutes;
