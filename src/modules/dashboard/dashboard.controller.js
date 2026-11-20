import { HTTP_STATUS } from "../../constants/httpStatus.js";
import { labels } from "../../labels/index.js";
import { catchAsync } from "../../utils/catchAsync.js";
import { sendResponse } from "../../utils/sendResponse.js";
import {
  bankBalancesService,
  dashboardSummaryService,
  investmentReportExportService,
  investmentReportGenerateService,
  investmentReportLatestService,
} from "./dashboard.service.js";

export const bankBalancesController = catchAsync(async (_req, res) => {
  const data = await bankBalancesService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.dashboardBankBalancesFetchedSuccessfully,
    data,
  });
});

export const dashboardSummaryController = catchAsync(async (_req, res) => {
  const data = await dashboardSummaryService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.dashboardSummaryFetchedSuccessfully,
    data,
  });
});

export const investmentReportLatestController = catchAsync(async (_req, res) => {
  const data = await investmentReportLatestService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.investmentReportFetchedSuccessfully,
    data,
  });
});

export const investmentReportGenerateController = catchAsync(
  async (req, res) => {
    const data = await investmentReportGenerateService(req.body, req.user);
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: data.fromCache
        ? labels.investmentReportFetchedSuccessfully
        : labels.investmentReportGeneratedSuccessfully,
      data,
    });
  },
);

export const investmentReportExportController = catchAsync(async (req, res) => {
  const data = await investmentReportExportService(req.body, req.user);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.investmentReportFetchedSuccessfully,
    data,
  });
});
