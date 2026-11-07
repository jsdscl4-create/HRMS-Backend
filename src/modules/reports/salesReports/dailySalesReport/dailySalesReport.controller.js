import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import { dailySalesReportService } from "./dailySalesReport.service.js";

export const dailySalesReportController = catchAsync(async (req, res) => {
  const data = await dailySalesReportService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.dailySalesReportFetchedSuccessfully || "Daily sales report fetched",
    data,
  });
});
