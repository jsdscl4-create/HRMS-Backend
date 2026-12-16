import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { labels } from "../../../labels/index.js";
import { catchAsync } from "../../../utils/catchAsync.js";
import { sendResponse } from "../../../utils/sendResponse.js";
import {
  allowanceTypeByIdService,
  allowanceTypeListService,
  allowanceTypeNameIdService,
  createAllowanceTypeService,
  deleteAllowanceTypeService,
  updateAllowanceTypeService,
} from "./allowanceType.service.js";

export const createAllowanceTypeController = catchAsync(async (req, res) => {
  const userId = req.user.userId;
  const addAllowanceType = await createAllowanceTypeService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.allowanceTypeCreatedSuccessfully,
    data: addAllowanceType,
  });
});

export const updateAllowanceTypeController = catchAsync(async (req, res) => {
  const updatedAllowanceType = await updateAllowanceTypeService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.allowanceTypeUpdatedSuccessfully,
    data: updatedAllowanceType,
  });
});

export const deleteAllowanceTypeController = catchAsync(async (req, res) => {
  const deletedAllowanceType = await deleteAllowanceTypeService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.allowanceTypeDeletedSuccessfully,
    data: deletedAllowanceType,
  });
});

export const allowanceTypeListController = catchAsync(async (req, res) => {
  const allowanceTypes = await allowanceTypeListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.allowanceTypeFetchedSuccessfully,
    data: allowanceTypes,
  });
});

export const allowanceTypeNameIdController = catchAsync(async (req, res) => {
  const allowanceTypes = await allowanceTypeNameIdService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.allowanceTypeFetchedSuccessfully,
    data: allowanceTypes,
  });
});

export const allowanceTypeByIdController = catchAsync(async (req, res) => {
  const allowanceType = await allowanceTypeByIdService(req.params.id);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.allowanceTypeFetchedSuccessfully,
    data: allowanceType,
  });
});
