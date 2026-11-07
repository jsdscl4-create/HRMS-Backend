import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import { clientLedgerReportService } from "./clientLedger.service.js";

export const clientLedgerReportController = catchAsync(async (req, res) => {
  const data = await clientLedgerReportService(req.body, req.user);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.clientLedgerReportFetchedSuccessfully,
    data,
  });
});
