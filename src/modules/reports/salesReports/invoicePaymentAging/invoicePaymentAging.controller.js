import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import { invoicePaymentAgingService } from "./invoicePaymentAging.service.js";

export const invoicePaymentAgingController = catchAsync(async (req, res) => {
  const data = await invoicePaymentAgingService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.invoicePaymentAgingFetchedSuccessfully,
    data,
  });
});
