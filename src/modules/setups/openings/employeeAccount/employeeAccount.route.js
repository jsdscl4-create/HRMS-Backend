import { Router } from "express";
import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import EmployeeBadDebtAccountModal from "../../../../model/employeeBadDebtAccount.model.js";
import EmployeeEBFAccountModal from "../../../../model/employeeEbfAccount.model.js";
import EmployeeLoanAccountModal from "../../../../model/employeeLoanAccount.model.js";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";

const listAccounts = (Model) =>
  catchAsync(async (_req, res) => {
    const rows = await Model.find({}).sort({ name: 1 }).lean();
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.employeeAccountsFetchedSuccessfully,
      data: rows,
    });
  });

export const ebfAccountRoutes = Router();
ebfAccountRoutes.get(
  "/list",
  authMiddleware,
  listAccounts(EmployeeEBFAccountModal),
);

export const loanAccountRoutes = Router();
loanAccountRoutes.get(
  "/list",
  authMiddleware,
  listAccounts(EmployeeLoanAccountModal),
);

export const badDebtAccountRoutes = Router();
badDebtAccountRoutes.get(
  "/list",
  authMiddleware,
  listAccounts(EmployeeBadDebtAccountModal),
);
