import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { catchAsync } from "../../../utils/catchAsync.js";
import { sendResponse } from "../../../utils/sendResponse.js";
import {
  getAvgRateReportService,
  getPurchaseReportService,
  getRatesPreviewService,
  recalculateService,
  recalculateWithRatesService,
  verifyCostingService,
} from "./costing.service.js";

export const costingAvgRateReportController = catchAsync(async (req, res) => {
  const data = await getAvgRateReportService(req.filters || req.query);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: "Avg rate report fetched successfully",
    data,
  });
});

export const costingRatesController = catchAsync(async (req, res) => {
  const data = await getRatesPreviewService(req.filters || req.query);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: "Costing rates preview fetched successfully",
    data,
  });
});

export const costingReportController = catchAsync(async (req, res) => {
  const data = await getPurchaseReportService(req.filters || req.query);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: "Purchase costing report fetched successfully",
    data,
  });
});

export const costingRecalculateController = catchAsync(async (req, res) => {
  const result = await recalculateService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: result.message,
    data: result.data,
  });
});

export const costingRecalculateWithRatesController = catchAsync(
  async (req, res) => {
    const result = await recalculateWithRatesService(req.body);
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: result.message,
      data: result.data,
    });
  },
);

export const costingVerifyController = catchAsync(async (req, res) => {
  const filters = req.filters || req.query;
  const data = await verifyCostingService({
    ...filters,
    limit: filters.all ? 0 : filters.limit || 50,
    includeLines: filters.all ? false : filters.includeLines !== false,
  });
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: "Costing verification fetched successfully",
    data,
  });
});
