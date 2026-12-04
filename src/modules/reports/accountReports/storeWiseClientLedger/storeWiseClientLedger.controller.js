import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import { storeWiseClientLedgerService } from "./storeWiseClientLedger.service.js";

export const storeWiseClientLedgerController = catchAsync(async (req, res) => {
  const payload = req.filters || req.body || {};
  const data = await storeWiseClientLedgerService(payload);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.storeWiseClientLedgerFetchedSuccessfully,
    data,
  });
});
