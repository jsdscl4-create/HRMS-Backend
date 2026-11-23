import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  accountSummaryExportService,
  accountSummaryLookupsService,
  accountSummaryService,
} from "./accountSummary.service.js";

export const accountSummaryLookupsController = catchAsync(async (req, res) => {
  const data = await accountSummaryLookupsService(req.query || {});
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message:
      labels.accountSummaryLookupsFetchedSuccessfully ||
      "Account summary lookups fetched successfully",
    data,
  });
});

export const accountSummaryQueryController = catchAsync(async (req, res) => {
  const data = await accountSummaryService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message:
      labels.accountSummaryFetchedSuccessfully ||
      "Account summary report fetched successfully",
    data,
  });
});

export const accountSummaryExportController = catchAsync(async (req, res) => {
  try {
    await accountSummaryExportService(req.filters || req.body || {}, res);
  } catch (error) {
    if (res.headersSent) {
      res.destroy(error);
      return;
    }
    throw error;
  }
});
