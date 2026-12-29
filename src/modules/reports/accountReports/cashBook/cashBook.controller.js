import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  cashBookAccountsService,
  cashBookReportService,
} from "./cashBook.service.js";

export const cashBookReportController = catchAsync(async (req, res) => {
  const data = await cashBookReportService(req.body, req.user);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.cashBookFetchedSuccessfully,
    data,
  });
});

export const cashBookAccountsController = catchAsync(async (req, res) => {
  const data = await cashBookAccountsService(req.filters || req.query, req.user);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.cashBookAccountsFetchedSuccessfully,
    data,
  });
});
