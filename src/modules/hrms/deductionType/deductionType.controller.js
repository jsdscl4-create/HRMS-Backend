import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { labels } from "../../../labels/index.js";
import { catchAsync } from "../../../utils/catchAsync.js";
import { sendResponse } from "../../../utils/sendResponse.js";
import {
  createDeductionTypeService,
  deductionTypeByIdService,
  deductionTypeListService,
  deductionTypeNameIdService,
  deleteDeductionTypeService,
  updateDeductionTypeService,
} from "./deductionType.service.js";

export const createDeductionTypeController = catchAsync(async (req, res) => {
  const userId = req.user.userId;
  const addDeductionType = await createDeductionTypeService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.deductionTypeCreatedSuccessfully,
    data: addDeductionType,
  });
});

export const updateDeductionTypeController = catchAsync(async (req, res) => {
  const updatedDeductionType = await updateDeductionTypeService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.deductionTypeUpdatedSuccessfully,
    data: updatedDeductionType,
  });
});

export const deleteDeductionTypeController = catchAsync(async (req, res) => {
  const deletedDeductionType = await deleteDeductionTypeService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.deductionTypeDeletedSuccessfully,
    data: deletedDeductionType,
  });
});

export const deductionTypeListController = catchAsync(async (req, res) => {
  const deductionTypes = await deductionTypeListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.deductionTypeFetchedSuccessfully,
    data: deductionTypes,
  });
});

export const deductionTypeNameIdController = catchAsync(async (req, res) => {
  const deductionTypes = await deductionTypeNameIdService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.deductionTypeFetchedSuccessfully,
    data: deductionTypes,
  });
});

export const deductionTypeByIdController = catchAsync(async (req, res) => {
  const deductionType = await deductionTypeByIdService(req.params.id);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.deductionTypeFetchedSuccessfully,
    data: deductionType,
  });
});
