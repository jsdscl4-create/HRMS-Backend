import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { labels } from "../../../labels/index.js";
import { catchAsync } from "../../../utils/catchAsync.js";
import { sendResponse } from "../../../utils/sendResponse.js";
import {
  createDepartmentService,
  deleteDepartmentService,
  departmentListService,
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
  const updatedDepartment = await updateDepartmentService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.departmentUpdatedSuccessfully,
    data: updatedDepartment,
  });
});

export const deleteDepartmentController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const deletedDepartment = await deleteDepartmentService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.departmentDeletedSuccessfully,
    data: deletedDepartment,
  });
});

export const departmentListController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const departments = await departmentListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.departmentFetchedSuccessfully,
    data: departments,
  });
});
