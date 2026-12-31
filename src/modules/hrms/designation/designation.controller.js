import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { labels } from "../../../labels/index.js";
import { catchAsync } from "../../../utils/catchAsync.js";
import { sendResponse } from "../../../utils/sendResponse.js";
import {
  createDesignationService,
  deleteDesignationService,
  designationByDepartmentService,
  designationByIdService,
  designationListService,
  designationNameIdService,
  updateDesignationService,
} from "./designation.service.js";

export const createDesignationController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const addDesignation = await createDesignationService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.designationCreatedSuccessfully,
    data: addDesignation,
  });
});

export const updateDesignationController = catchAsync(async (req, res) => {
  const updatedDesignation = await updateDesignationService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.designationUpdatedSuccessfully,
    data: updatedDesignation,
  });
});

export const deleteDesignationController = catchAsync(async (req, res) => {
  const deletedDesignation = await deleteDesignationService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.designationDeletedSuccessfully,
    data: deletedDesignation,
  });
});

export const designationListController = catchAsync(async (req, res) => {
  const designations = await designationListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.designationFetchedSuccessfully,
    data: designations,
  });
});

export const designationNameIdController = catchAsync(async (req, res) => {
  const designations = await designationNameIdService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.designationFetchedSuccessfully,
    data: designations,
  });
});

export const designationByDepartmentController = catchAsync(
  async (req, res) => {
    const designations = await designationByDepartmentService(
      req.params.departmentId,
    );
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.designationFetchedSuccessfully,
      data: designations,
    });
  },
);

export const designationByIdController = catchAsync(async (req, res) => {
  const designation = await designationByIdService(req.params.id);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.designationFetchedSuccessfully,
    data: designation,
  });
});
