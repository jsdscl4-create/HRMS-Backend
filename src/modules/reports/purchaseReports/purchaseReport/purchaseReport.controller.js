import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import { purchaseReportService } from "./purchaseReport.service.js";

export const purchaseReportController = catchAsync(async (req, res) => {
  const data = await purchaseReportService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.purchaseReportFetchedSuccessfully,
    data,
  });
});
