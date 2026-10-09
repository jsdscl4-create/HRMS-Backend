import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  bulkCreateSubChannelService,
  createSubChannelService,
  deleteSubChannelService,
  subChannelListService,
  updateSubChannelService,
} from "./subChannel.service.js";

export const createSubChannelController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await createSubChannelService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.subChannelCreatedSuccessfully,
    data,
  });
});

export const bulkCreateSubChannelController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await bulkCreateSubChannelService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.subChannelBulkCreatedSuccessfully,
    data,
  });
});

export const updateSubChannelController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await updateSubChannelService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.subChannelUpdatedSuccessfully,
    data,
  });
});

export const deleteSubChannelController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await deleteSubChannelService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.subChannelDeletedSuccessfully,
    data,
  });
});

export const subChannelListController = catchAsync(async (_req, res) => {
  const data = await subChannelListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.subChannelFetchedSuccessfully,
    data,
  });
});
