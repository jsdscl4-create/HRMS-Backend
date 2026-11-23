import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  yearEndCommitService,
  yearEndPreviewService,
  yearEndYearsService,
} from "./yearEnd.service.js";

export const yearEndYearsController = catchAsync(async (_req, res) => {
  const data = await yearEndYearsService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.yearEndYearsFetchedSuccessfully,
    data,
  });
});

export const yearEndPreviewController = catchAsync(async (req, res) => {
  const data = await yearEndPreviewService(req.filters || req.query);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.yearEndPreviewFetchedSuccessfully,
    data,
  });
});

export const yearEndCommitController = catchAsync(async (req, res) => {
  const data = await yearEndCommitService(
    req.body,
    req.user?.userId || req.user?._id,
  );
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.yearEndCommitSuccess,
    data,
  });
});
