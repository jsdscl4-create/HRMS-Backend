import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  bulkCreateChannelService,
  channelListService,
  createChannelService,
  deleteChannelService,
  updateChannelService,
} from "./channel.service.js";

export const createChannelController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await createChannelService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.channelCreatedSuccessfully,
    data,
  });
});

export const bulkCreateChannelController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await bulkCreateChannelService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.channelBulkCreatedSuccessfully,
    data,
  });
});

export const updateChannelController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await updateChannelService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.channelUpdatedSuccessfully,
    data,
  });
});

export const deleteChannelController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await deleteChannelService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.channelDeletedSuccessfully,
    data,
  });
});

export const channelListController = catchAsync(async (_req, res) => {
  const data = await channelListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.channelFetchedSuccessfully,
    data,
  });
});
