import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  voucherInvoiceRefExportService,
  voucherInvoiceRefQueryService,
} from "./voucherInvoiceRef.service.js";

export const voucherInvoiceRefQueryController = catchAsync(async (req, res) => {
  const data = await voucherInvoiceRefQueryService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.voucherInvoiceRefFetchedSuccessfully,
    data,
  });
});

export const voucherInvoiceRefExportController = catchAsync(async (req, res) => {
  try {
    await voucherInvoiceRefExportService(req.filters, res);
  } catch (error) {
    if (res.headersSent) {
      res.destroy(error);
      return;
    }
    throw error;
  }
});
