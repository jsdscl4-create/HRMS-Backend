import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import { dcReportService } from "./dcReport.service.js";

export const dcReportController = catchAsync(async (req, res) => {
  const data = await dcReportService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.dcReportFetchedSuccessfully,
    data,
  });
});
