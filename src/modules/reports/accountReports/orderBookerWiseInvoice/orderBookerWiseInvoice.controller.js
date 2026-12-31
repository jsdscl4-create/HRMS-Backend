import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import { orderBookerWiseInvoiceService } from "./orderBookerWiseInvoice.service.js";

export const orderBookerWiseInvoiceController = catchAsync(
  async (req, res) => {
    const data = await orderBookerWiseInvoiceService(req.body, req.user);
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.orderBookerWiseInvoiceFetchedSuccessfully,
      data,
    });
  },
);
