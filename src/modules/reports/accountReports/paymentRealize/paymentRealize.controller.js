import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  paymentRealizeExportService,
  paymentRealizeLookupsService,
  paymentRealizeService,
} from "./paymentRealize.service.js";

export const paymentRealizeLookupsController = catchAsync(async (req, res) => {
  const data = await paymentRealizeLookupsService(req.user);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.paymentRealizeLookupsFetchedSuccessfully,
    data,
  });
});

export const paymentRealizeQueryController = catchAsync(async (req, res) => {
  const data = await paymentRealizeService(req.body, req.user);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message:
      labels.paymentRealizeFetchedSuccessfully ||
      "Payment realize report fetched successfully",
    data,
  });
});

export const paymentRealizeExportController = catchAsync(async (req, res) => {
  try {
    await paymentRealizeExportService(
      { ...(req.filters || {}), user: req.user },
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
