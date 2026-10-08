import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { labels } from "../../../labels/index.js";
import { catchAsync } from "../../../utils/catchAsync.js";
import { sendResponse } from "../../../utils/sendResponse.js";
import {
    allowanceTypeListService,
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
  const userId = req.user.userId;
  const addAllowanceType = await updateAllowanceTypeService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.allowanceTypeUpdatedSuccessfully,
    data: addAllowanceType,
  });
});
export const deleteAllowanceTypeController = catchAsync(async (req, res) => {
  const userId = req.user.userId;
  const addAllowanceType = await deleteAllowanceTypeService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.allowanceTypeDeletedSuccessfully,
    data: addAllowanceType,
  });
});

export const allowanceTypeListController = catchAsync(async (req, res) => {
  const userId = req.user.userId;
  const addAllowanceType = await allowanceTypeListService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.allowanceTypeFetchedSuccessfully,
    data: addAllowanceType,
  });
});
