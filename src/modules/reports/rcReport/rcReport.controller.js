import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { labels } from "../../../labels/index.js";
import { catchAsync } from "../../../utils/catchAsync.js";
import { sendResponse } from "../../../utils/sendResponse.js";
import {
  rcReportExportService,
  rcReportService,
} from "./rcReport.service.js";

export const rcReportQueryController = catchAsync(async (req, res) => {
  const data = await rcReportService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    status: true,
    message: labels.rcReportFetchedSuccessfully || "RC report fetched",
    data,
  });
});

export const rcReportExportController = catchAsync(async (req, res) => {
  try {
    await rcReportExportService(req.filters, res);
  } catch (error) {
    if (res.headersSent) {
      res.destroy(error);
      return;
    }
    throw error;
  }
});
