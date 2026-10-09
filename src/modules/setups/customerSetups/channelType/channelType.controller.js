import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  bulkCreateChannelTypeService,
  channelTypeListService,
  createChannelTypeService,
  deleteChannelTypeService,
  updateChannelTypeService,
} from "./channelType.service.js";

export const createChannelTypeController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await createChannelTypeService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.channelTypeCreatedSuccessfully,
    data,
  });
});

export const bulkCreateChannelTypeController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await bulkCreateChannelTypeService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.channelTypeBulkCreatedSuccessfully,
    data,
  });
});

export const updateChannelTypeController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await updateChannelTypeService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.channelTypeUpdatedSuccessfully,
    data,
  });
});

export const deleteChannelTypeController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await deleteChannelTypeService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.channelTypeDeletedSuccessfully,
    data,
  });
});

export const channelTypeListController = catchAsync(async (_req, res) => {
  const data = await channelTypeListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.channelTypeFetchedSuccessfully,
    data,
  });
});
