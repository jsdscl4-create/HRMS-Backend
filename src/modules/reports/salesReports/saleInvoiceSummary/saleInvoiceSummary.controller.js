import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import { saleInvoiceSummaryService } from "./saleInvoiceSummary.service.js";

export const saleInvoiceSummaryController = catchAsync(async (req, res) => {
  const data = await saleInvoiceSummaryService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.salesInvoiceSummaryFetchedSuccessfully,
    data,
  });
});
