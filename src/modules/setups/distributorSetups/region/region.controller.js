import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  bulkCreateRegionService,
  createRegionService,
  deleteRegionService,
  regionListService,
  updateRegionService,
} from "./region.service.js";

export const createRegionController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await createRegionService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.regionCreatedSuccessfully,
    data,
  });
});

export const bulkCreateRegionController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await bulkCreateRegionService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.regionBulkCreatedSuccessfully,
    data,
  });
});

export const updateRegionController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await updateRegionService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.regionUpdatedSuccessfully,
    data,
  });
});

export const deleteRegionController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await deleteRegionService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.regionDeletedSuccessfully,
    data,
  });
});

export const regionListController = catchAsync(async (_req, res) => {
  const data = await regionListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.regionFetchedSuccessfully,
    data,
  });
});
