import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { labels } from "../../../labels/index.js";
import { catchAsync } from "../../../utils/catchAsync.js";
import { sendResponse } from "../../../utils/sendResponse.js";
import {
  createRcService,
  rcListService,
  postRcService,
  unpostRcService,
  updateRcService,
} from "./rc.service.js";

export const createRcController = catchAsync(async (req, res) => {
  const data = await createRcService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.rcCreatedSuccessfully,
    data,
  });
});

export const updateRcController = catchAsync(async (req, res) => {
  const data = await updateRcService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.rcUpdatedSuccessfully,
    data,
  });
});

export const postRcController = catchAsync(async (req, res) => {
  const data = await postRcService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.rcPostedSuccessfully,
    data,
  });
});

export const unpostRcController = catchAsync(async (req, res) => {
  const data = await unpostRcService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.rcUnpostedSuccessfully,
    data,
  });
});

export const rcListController = catchAsync(async (req, res) => {
  const result = await rcListService(req.query || {});
  if (Array.isArray(result)) {
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.rcFetchedSuccessfully,
      data: result,
    });
    return;
  }
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.rcFetchedSuccessfully,
    data: result.data,
    total: result.total,
    page: result.page,
    limit: result.limit,
  });
});
