import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import { orderReportService } from "./orderReport.service.js";

export const orderReportController = catchAsync(async (req, res) => {
  const data = await orderReportService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.orderReportFetchedSuccessfully,
    data,
  });
});
