import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  salesDumpWithCostExportService,
  salesDumpWithCostLookupsService,
  salesDumpWithCostQueryService,
} from "./salesDumpWithCost.service.js";

export const salesDumpWithCostQueryController = catchAsync(async (req, res) => {
  const data = await salesDumpWithCostQueryService(req.body, req.user);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.salesDumpWithCostFetchedSuccessfully,
    data,
  });
});

export const salesDumpWithCostLookupsController = catchAsync(
  async (_req, res) => {
    const data = await salesDumpWithCostLookupsService();
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.salesDumpLookupsFetchedSuccessfully,
      data,
    });
  },
);

export const salesDumpWithCostExportController = catchAsync(async (req, res) => {
  try {
    await salesDumpWithCostExportService(req.filters, req.user, res);
  } catch (error) {
    // Once the download has started a JSON error body is impossible — cut the stream.
    if (res.headersSent) {
      res.destroy(error);
      return;
    }
    throw error;
  }
});
