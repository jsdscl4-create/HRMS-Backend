import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  bookerWiseLedgerExportService,
  bookerWiseLedgerService,
} from "./bookerWiseLedger.service.js";

export const bookerWiseLedgerQueryController = catchAsync(async (req, res) => {
  const data = await bookerWiseLedgerService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message:
      labels.bookerWiseLedgerFetchedSuccessfully ||
      "Booker wise ledger fetched successfully",
    data,
  });
});

export const bookerWiseLedgerExportController = catchAsync(async (req, res) => {
  try {
    await bookerWiseLedgerExportService(req.filters, res);
  } catch (error) {
    if (res.headersSent) {
      res.destroy(error);
      return;
    }
    throw error;
  }
});
