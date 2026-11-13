import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  salesDumpExportService,
  salesDumpLookupsService,
  salesDumpQueryService,
} from "./salesDump.service.js";

export const salesDumpQueryController = catchAsync(async (req, res) => {
  const data = await salesDumpQueryService(req.body, req.user);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.salesDumpFetchedSuccessfully,
    data,
  });
});

export const salesDumpLookupsController = catchAsync(async (_req, res) => {
  const data = await salesDumpLookupsService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.salesDumpLookupsFetchedSuccessfully,
    data,
  });
});

export const salesDumpExportController = catchAsync(async (req, res) => {
  try {
    await salesDumpExportService(req.filters, req.user, res);
  } catch (error) {
    // Once the download has started a JSON error body is impossible — cut the stream.
    if (res.headersSent) {
      res.destroy(error);
      return;
    }
    throw error;
  }
});
