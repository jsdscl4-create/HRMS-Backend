import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  bookerAttendanceExportService,
  bookerAttendanceLookupsService,
  bookerAttendanceService,
} from "./bookerAttendance.service.js";

export const bookerAttendanceLookupsController = catchAsync(
  async (_req, res) => {
    const data = await bookerAttendanceLookupsService();
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message:
        labels.bookerAttendanceLookupsFetchedSuccessfully ||
        "Booker attendance lookups fetched successfully",
      data,
    });
  },
);

export const bookerAttendanceQueryController = catchAsync(async (req, res) => {
  const data = await bookerAttendanceService(req.body || {});
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message:
      labels.bookerAttendanceFetchedSuccessfully ||
      "Booker attendance report fetched successfully",
    data,
  });
});

export const bookerAttendanceExportController = catchAsync(
  async (req, res) => {
    try {
      await bookerAttendanceExportService(
        req.filters || req.body || {},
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
