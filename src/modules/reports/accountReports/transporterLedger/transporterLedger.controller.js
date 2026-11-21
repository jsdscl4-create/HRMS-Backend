import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  transporterLedgerDetailService,
  transporterLedgerSummaryService,
} from "./transporterLedger.service.js";

export const transporterLedgerDetailController = catchAsync(async (req, res) => {
  const data = await transporterLedgerDetailService(req.filters || req.query);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.transporterLedgerFetchedSuccessfully,
    data,
  });
});

export const transporterLedgerSummaryController = catchAsync(
  async (req, res) => {
    const data = await transporterLedgerSummaryService(
      req.filters || req.query,
    );
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.transporterLedgerSummaryFetchedSuccessfully,
      data,
    });
  },
);
