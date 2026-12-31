import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  knockoffRemainingExportService,
  knockoffRemainingLookupsService,
  knockoffRemainingService,
} from "./knockoffRemaining.service.js";

export const knockoffRemainingLookupsController = catchAsync(
  async (_req, res) => {
    const data = await knockoffRemainingLookupsService();
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.knockoffRemainingLookupsFetchedSuccessfully,
      data,
    });
  },
);

export const knockoffRemainingQueryController = catchAsync(async (req, res) => {
  const data = await knockoffRemainingService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message:
      labels.knockoffRemainingFetchedSuccessfully ||
      "Knockoff remaining report fetched successfully",
    data,
  });
});

export const knockoffRemainingExportController = catchAsync(
  async (req, res) => {
    try {
      await knockoffRemainingExportService(req.filters, res);
    } catch (error) {
      if (res.headersSent) {
        res.destroy(error);
        return;
      }
      throw error;
    }
  },
);
