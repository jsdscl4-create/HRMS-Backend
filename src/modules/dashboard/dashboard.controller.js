import { HTTP_STATUS } from "../../constants/httpStatus.js";
import { labels } from "../../labels/index.js";
import { catchAsync } from "../../utils/catchAsync.js";
import { sendResponse } from "../../utils/sendResponse.js";
import {
  bankBalancesService,
  dashboardSummaryService,
  investmentReportGenerateService,
  investmentReportLatestService,
} from "./dashboard.service.js";

export const bankBalancesController = catchAsync(async (req, res) => {
  const data = await bankBalancesService(req.user);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.dashboardBankBalancesFetchedSuccessfully,
    data,
  });
});

export const dashboardSummaryController = catchAsync(async (req, res) => {
  const data = await dashboardSummaryService(req.user);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.dashboardSummaryFetchedSuccessfully,
    data,
  });
});

export const investmentReportLatestController = catchAsync(async (req, res) => {
  const data = await investmentReportLatestService(req.user);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.investmentReportFetchedSuccessfully,
    data,
  });
});

export const investmentReportGenerateController = catchAsync(
  async (req, res) => {
    const data = await investmentReportGenerateService(req.user, req.body);
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.investmentReportGeneratedSuccessfully,
      data,
    });
  },
);

export const investmentReportExportController = catchAsync(async (req, res) => {
  // Excel is built on the frontend from the mapped report payload.
  const data = await investmentReportGenerateService(req.user, {
    ...req.body,
    force: false,
  });
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.investmentReportFetchedSuccessfully,
    data,
  });
});
