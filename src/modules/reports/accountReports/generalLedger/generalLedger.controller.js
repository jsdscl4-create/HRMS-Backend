import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import { generalLedgerReportService } from "./generalLedger.service.js";

export const generalLedgerReportController = catchAsync(async (req, res) => {
  const data = await generalLedgerReportService(req.body, req.user);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.generalLedgerReportFetchedSuccessfully,
    data,
  });
});
