import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  periodActivityExportService,
  periodActivityLookupsService,
  periodActivityService,
} from "./periodActivity.service.js";

export const periodActivityLookupsController = catchAsync(async (req, res) => {
  const data = await periodActivityLookupsService(req.query || {}, req.user);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message:
      labels.periodActivityLookupsFetchedSuccessfully ||
      "Period activity lookups fetched successfully",
    data,
  });
});

export const periodActivityQueryController = catchAsync(async (req, res) => {
  const data = await periodActivityService(req.body, req.user);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message:
      labels.periodActivityFetchedSuccessfully ||
      "Period activity report fetched successfully",
    data,
  });
});

export const periodActivityExportController = catchAsync(async (req, res) => {
  try {
    await periodActivityExportService(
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
