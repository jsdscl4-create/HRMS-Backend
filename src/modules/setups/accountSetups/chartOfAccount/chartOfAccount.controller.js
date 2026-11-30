import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  chartOfAccountBalanceService,
  chartOfAccountListForReportsService,
  chartOfAccountListService,
  chartOfAccountStage4Service,
  createChartOfAccountService,
  deleteChartOfAccountService,
  toggleChartOfAccountStatusService,
  updateChartOfAccountService,
} from "./chartOfAccount.service.js";

export const createChartOfAccountController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const account = await createChartOfAccountService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.chartOfAccountCreatedSuccessfully,
    data: account,
  });
});

export const updateChartOfAccountController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const account = await updateChartOfAccountService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.chartOfAccountUpdatedSuccessfully,
    data: account,
  });
});

export const deleteChartOfAccountController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const account = await deleteChartOfAccountService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.chartOfAccountDeletedSuccessfully,
    data: account,
  });
});

export const chartOfAccountListController = catchAsync(async (req, res) => {
  const accounts = await chartOfAccountListService(req.user);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.chartOfAccountFetchedSuccessfully,
    data: accounts,
  });
});

export const chartOfAccountListForReportsController = catchAsync(
  async (_req, res) => {
    const accounts = await chartOfAccountListForReportsService();
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.chartOfAccountFetchedSuccessfully,
      data: accounts,
    });
  },
);

export const chartOfAccountStage4Controller = catchAsync(async (req, res) => {
  const accounts = await chartOfAccountStage4Service(req.user);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.chartOfAccountStage4FetchedSuccessfully,
    data: accounts,
  });
});

export const chartOfAccountBalanceController = catchAsync(async (req, res) => {
  const chartOfAccountId =
    req.params?.id || req.query?.chartOfAccountId || req.body?.chartOfAccountId;
  const data = await chartOfAccountBalanceService(chartOfAccountId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message:
      labels.chartOfAccountBalanceFetchedSuccessfully ||
      "Account balance fetched successfully",
    data,
  });
});

export const toggleChartOfAccountStatusController = catchAsync(
  async (req, res) => {
    const userId = req.user?.userId;
    const account = await toggleChartOfAccountStatusService(req.body, userId);
    const active = account?.isActive !== false;
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: active
        ? labels.chartOfAccountActivatedSuccessfully
        : labels.chartOfAccountDeactivatedSuccessfully,
      data: account,
    });
  },
);
