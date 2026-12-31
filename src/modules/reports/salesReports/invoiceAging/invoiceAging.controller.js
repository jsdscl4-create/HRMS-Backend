import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import { invoiceAgingService } from "./invoiceAging.service.js";

export const invoiceAgingController = catchAsync(async (req, res) => {
  const data = await invoiceAgingService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message:
      labels.invoiceAgingFetchedSuccessfully ||
      "Invoice aging report fetched successfully",
    data,
  });
});
