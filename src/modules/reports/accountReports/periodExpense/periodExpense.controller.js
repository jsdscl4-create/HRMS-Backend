import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  periodExpenseExportService,
  periodExpenseLookupsService,
  periodExpenseService,
} from "./periodExpense.service.js";

export const periodExpenseLookupsController = catchAsync(async (_req, res) => {
  const data = await periodExpenseLookupsService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message:
      labels.periodExpenseLookupsFetchedSuccessfully ||
      "Period expense lookups fetched successfully",
    data,
  });
});

export const periodExpenseQueryController = catchAsync(async (req, res) => {
  const data = await periodExpenseService(req.body, req.user);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message:
      labels.periodExpenseFetchedSuccessfully ||
      "Period expense report fetched successfully",
    data,
  });
});

export const periodExpenseExportController = catchAsync(async (req, res) => {
  try {
    await periodExpenseExportService(
      { ...(req.filters || req.body || {}), user: req.user },
      res,
    );
  } catch (error) {
    if (res.headersSent) {
      res.destroy(error);
      return;
    }
    throw error;
  }
});
