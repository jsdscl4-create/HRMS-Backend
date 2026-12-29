import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  periodExpenseRevenueExportService,
  periodExpenseRevenueLookupsService,
  periodExpenseRevenueService,
} from "./periodExpenseRevenue.service.js";

export const periodExpenseRevenueLookupsController = catchAsync(
  async (_req, res) => {
    const data = await periodExpenseRevenueLookupsService();
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message:
        labels.periodExpenseRevenueLookupsFetchedSuccessfully ||
        "Period expense and revenue lookups fetched successfully",
      data,
    });
  },
);

export const periodExpenseRevenueQueryController = catchAsync(
  async (req, res) => {
    const data = await periodExpenseRevenueService(
      req.body || req.query || {},
      req.user,
    );
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message:
        labels.periodExpenseRevenueFetchedSuccessfully ||
        "Period expense and revenue report fetched successfully",
      data,
    });
  },
);

export const periodExpenseRevenueExportController = catchAsync(
  async (req, res) => {
    try {
      await periodExpenseRevenueExportService(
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
  },
);
