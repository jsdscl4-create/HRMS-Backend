import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  logReportFilterOptionsService,
  logReportService,
} from "./logReport.service.js";

export const logReportController = catchAsync(async (req, res) => {
  const data = await logReportService(req.filters || req.query);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.logReportFetchedSuccessfully,
    data,
  });
});

export const logReportFilterOptionsController = catchAsync(
  async (_req, res) => {
    const data = await logReportFilterOptionsService();
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.logReportFilterOptionsFetchedSuccessfully,
      data,
    });
  },
);
