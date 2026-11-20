import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import { taxReportService } from "./taxReport.service.js";

export const taxReportController = catchAsync(async (req, res) => {
  const data = await taxReportService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.taxReportFetchedSuccessfully,
    data,
  });
});
