import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  chequeTransactionExportService,
  chequeTransactionLookupsService,
  chequeTransactionService,
} from "./chequeTransaction.service.js";

export const chequeTransactionLookupsController = catchAsync(
  async (_req, res) => {
    const data = await chequeTransactionLookupsService();
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.chequeTransactionLookupsFetchedSuccessfully,
      data,
    });
  },
);

export const chequeTransactionQueryController = catchAsync(async (req, res) => {
  const data = await chequeTransactionService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message:
      labels.chequeTransactionFetchedSuccessfully ||
      "Cheque transaction report fetched successfully",
    data,
  });
});

export const chequeTransactionExportController = catchAsync(
  async (req, res) => {
    try {
      await chequeTransactionExportService(req.filters, res);
    } catch (error) {
      if (res.headersSent) {
        res.destroy(error);
        return;
      }
      throw error;
    }
  },
);
