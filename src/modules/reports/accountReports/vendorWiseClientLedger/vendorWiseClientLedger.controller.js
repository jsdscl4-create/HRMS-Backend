import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import { vendorWiseClientLedgerService } from "./vendorWiseClientLedger.service.js";

export const vendorWiseClientLedgerController = catchAsync(async (req, res) => {
  const data = await vendorWiseClientLedgerService(req.filters || req.query);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.vendorWiseClientLedgerFetchedSuccessfully,
    data,
  });
});
