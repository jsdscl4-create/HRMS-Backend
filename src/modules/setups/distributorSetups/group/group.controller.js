import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  bulkCreateGroupService,
  createGroupService,
  deleteGroupService,
  groupListService,
  updateGroupService,
} from "./group.service.js";

export const createGroupController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await createGroupService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.groupCreatedSuccessfully,
    data,
  });
});

export const bulkCreateGroupController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await bulkCreateGroupService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.groupBulkCreatedSuccessfully,
    data,
  });
});

export const updateGroupController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await updateGroupService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.groupUpdatedSuccessfully,
    data,
  });
});

export const deleteGroupController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await deleteGroupService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.groupDeletedSuccessfully,
    data,
  });
});

export const groupListController = catchAsync(async (_req, res) => {
  const data = await groupListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.groupFetchedSuccessfully,
    data,
  });
});
