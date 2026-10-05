import { HTTP_STATUS } from "../../constants/httpStatus.js";
import { labels } from "../../labels/index.js";
import { catchAsync } from "../../utils/catchAsync.js";
import { sendResponse } from "../../utils/sendResponse.js";
import {
  createDepartmentService,
  deleteDepartmentService,
  updateDepartmentService,
} from "./department.service.js";

export const createDepartmentController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const addDepartment = await createDepartmentService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.departmentCreatedSuccessfully,
    data: addDepartment,
  });
});

export const updateDepartmentController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const addDepartment = await updateDepartmentService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.departmentUpdatedSuccessfully,
    data: addDepartment,
  });
});

export const deleteDepartmentController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const addDepartment = await deleteDepartmentService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.departmentDeletedSuccessfully,
    data: addDepartment,
  });
});
