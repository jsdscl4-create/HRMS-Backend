import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  updateVisitAddressService,
  visitReportService,
} from "./visitReport.service.js";

export const visitReportController = catchAsync(async (req, res) => {
  const payload = req.filters || req.body || {};
  const data = await visitReportService(payload);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.visitReportFetchedSuccessfully,
    data,
  });
});

export const updateVisitAddressController = catchAsync(async (req, res) => {
  const data = await updateVisitAddressService(req.params.id, req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.visitReportAddressUpdatedSuccessfully,
    data,
  });
});
