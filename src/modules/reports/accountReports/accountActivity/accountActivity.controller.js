import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  accountActivityExportService,
  accountActivityLookupsService,
  accountActivityService,
} from "./accountActivity.service.js";

export const accountActivityLookupsController = catchAsync(async (req, res) => {
  const data = await accountActivityLookupsService(req.query || {}, req.user);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message:
      labels.accountActivityLookupsFetchedSuccessfully ||
      "Account activity lookups fetched successfully",
    data,
  });
});

export const accountActivityQueryController = catchAsync(async (req, res) => {
  const data = await accountActivityService(req.body, req.user);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message:
      labels.accountActivityFetchedSuccessfully ||
      "Account activity report fetched successfully",
    data,
  });
});

export const accountActivityExportController = catchAsync(async (req, res) => {
  try {
    await accountActivityExportService(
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
