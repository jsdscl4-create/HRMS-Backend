import { Router } from "express";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import {
  queryValidationPipe,
  validationPipe,
} from "../../../../middleware/validation.middleware.js";
import {
  cashBookAccountsController,
  cashBookReportController,
} from "./cashBook.controller.js";
import {
  cashBookAccountsQuerySchema,
  cashBookReportSchema,
} from "./cashBook.validation.js";

const cashBookRoutes = Router();

cashBookRoutes.get(
  "/cash-accounts",
  authMiddleware,
  queryValidationPipe(cashBookAccountsQuerySchema),
  cashBookAccountsController,
);

cashBookRoutes.post(
  "/",
  authMiddleware,
  validationPipe(cashBookReportSchema),
  cashBookReportController,
);

export default cashBookRoutes;
