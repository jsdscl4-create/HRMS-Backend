import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { labels } from "../../../labels/index.js";
import { catchAsync } from "../../../utils/catchAsync.js";
import { sendResponse } from "../../../utils/sendResponse.js";
import {
    createDeductionTypeService,
    deductionTypeListService,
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
  const userId = req.user.userId;
  const updatedDeductionType = await updateDeductionTypeService(
    req.body,
    userId,
  );
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.deductionTypeUpdatedSuccessfully,
    data: updatedDeductionType,
  });
});

export const deleteDeductionTypeController = catchAsync(async (req, res) => {
  const userId = req.user.userId;
  const deletedDeductionType = await deleteDeductionTypeService(
    req.body,
    userId,
  );
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.deductionTypeDeletedSuccessfully,
    data: deletedDeductionType,
  });
});

export const deductionTypeListController = catchAsync(async (req, res) => {
  const userId = req.user.userId;
  const deductionTypes = await deductionTypeListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.deductionTypeFetchedSuccessfully,
    data: deductionTypes,
  });
});
