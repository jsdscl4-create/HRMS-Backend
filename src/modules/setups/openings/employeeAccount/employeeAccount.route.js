import { Router } from "express";
import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import EmployeeBadDebtAccountModal from "../../../../model/employeeBadDebtAccount.model.js";
import {
  createEmployeeAccount,
  getEmployeeAccount,
  listEmployeeAccounts,
  updateEmployeeAccount,
} from "./employeeAccount.service.js";

const listHandler = (type) =>
  catchAsync(async (_req, res) => {
    const rows = await listEmployeeAccounts(type);
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.employeeAccountsFetchedSuccessfully,
      data: rows,
    });
  });

const detailHandler = (type) =>
  catchAsync(async (req, res) => {
    const row = await getEmployeeAccount(type, req.params.id);
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.employeeAccountFetchedSuccessfully,
      data: row,
    });
  });

const createHandler = (type) =>
  catchAsync(async (req, res) => {
    const row = await createEmployeeAccount(type, req.body);
    sendResponse(res, HTTP_STATUS.CREATED, {
      success: true,
      message: labels.employeeAccountCreatedSuccessfully,
      data: row,
    });
  });

const updateHandler = (type) =>
  catchAsync(async (req, res) => {
    const row = await updateEmployeeAccount(type, req.params.id, req.body);
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.employeeAccountUpdatedSuccessfully,
      data: row,
    });
  });

const accountRouter = (type) => {
  const router = Router();
  router.get("/", authMiddleware, listHandler(type));
  router.get("/list", authMiddleware, listHandler(type));
  router.get("/:id", authMiddleware, detailHandler(type));
  router.post("/", authMiddleware, createHandler(type));
  router.post("/create", authMiddleware, createHandler(type));
  router.patch("/:id", authMiddleware, updateHandler(type));
  router.patch("/update/:id", authMiddleware, updateHandler(type));
  return router;
};

export const ebfAccountRoutes = accountRouter("EBF");
export const loanAccountRoutes = accountRouter("Loan");
export const advanceAccountRoutes = accountRouter("Advance");

const listBadDebt = catchAsync(async (_req, res) => {
  const rows = await EmployeeBadDebtAccountModal.find({})
    .sort({ name: 1 })
    .lean();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.employeeAccountsFetchedSuccessfully,
    data: rows,
  });
});

export const badDebtAccountRoutes = Router();
badDebtAccountRoutes.get("/list", authMiddleware, listBadDebt);
