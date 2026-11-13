import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import { clientAgingLedgerService } from "./clientAgingLedger.service.js";

export const clientAgingLedgerController = catchAsync(async (req, res) => {
  const data = await clientAgingLedgerService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.clientAgingLedgerFetchedSuccessfully,
    data,
  });
});
