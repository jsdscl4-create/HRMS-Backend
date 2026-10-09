import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  bulkCreateLocalityService,
  createLocalityService,
  deleteLocalityService,
  localityListService,
  updateLocalityService,
} from "./locality.service.js";

export const createLocalityController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await createLocalityService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.localityCreatedSuccessfully,
    data,
  });
});

export const bulkCreateLocalityController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await bulkCreateLocalityService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.localityBulkCreatedSuccessfully,
    data,
  });
});

export const updateLocalityController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await updateLocalityService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.localityUpdatedSuccessfully,
    data,
  });
});

export const deleteLocalityController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await deleteLocalityService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.localityDeletedSuccessfully,
    data,
  });
});

export const localityListController = catchAsync(async (_req, res) => {
  const data = await localityListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.localityFetchedSuccessfully,
    data,
  });
});
