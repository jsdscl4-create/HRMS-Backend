import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import { trialBalanceReportService } from "./trialBalance.service.js";

export const trialBalanceReportController = catchAsync(async (req, res) => {
  const data = await trialBalanceReportService(req.body, req.user);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.trialBalanceReportFetchedSuccessfully,
    data,
  });
});
