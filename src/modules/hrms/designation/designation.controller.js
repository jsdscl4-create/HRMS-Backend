import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { labels } from "../../../labels/index.js";
import { catchAsync } from "../../../utils/catchAsync.js";
import { sendResponse } from "../../../utils/sendResponse.js";
import {
  createDesignationService,
  deleteDesignationService,
  designationListService,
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
  const userId = req.user?.userId;
  const updatedDesignation = await updateDesignationService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.designationUpdatedSuccessfully,
    data: updatedDesignation,
  });
});

export const deleteDesignationController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const deletedDesignation = await deleteDesignationService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.designationDeletedSuccessfully,
    data: deletedDesignation,
  });
});

export const designationListController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const designations = await designationListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.designationFetchedSuccessfully,
    data: designations,
  });
});
