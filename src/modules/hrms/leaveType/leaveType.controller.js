import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { labels } from "../../../labels/index.js";
import { catchAsync } from "../../../utils/catchAsync.js";
import { sendResponse } from "../../../utils/sendResponse.js";
import {
  createLeaveTypeService,
  deleteLeaveTypeService,
  leaveTypeListService,
  updateLeaveTypeService,
} from "./leaveType.service.js";

export const createLeaveTypeController = catchAsync(async (req, res) => {
  const userId = req.user.userId;
  const addLeaveType = await createLeaveTypeService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.leaveTypeCreatedSuccessfully,
    data: addLeaveType,
  });
});

export const updateLeaveTypeController = catchAsync(async (req, res) => {
  const userId = req.user.userId;
  const updatedLeaveType = await updateLeaveTypeService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.leaveTypeUpdatedSuccessfully,
    data: updatedLeaveType,
  });
});

export const deleteLeaveTypeController = catchAsync(async (req, res) => {
  const userId = req.user.userId;
  const deletedLeaveType = await deleteLeaveTypeService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.leaveTypeDeletedSuccessfully,
    data: deletedLeaveType,
  });
});

export const leaveTypeListController = catchAsync(async (req, res) => {
  const userId = req.user.userId;
  const records = await leaveTypeListService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.leaveTypeFetchedSuccessfully,
    data: records,
  });
});
