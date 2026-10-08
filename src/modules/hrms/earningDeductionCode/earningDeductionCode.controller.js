import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { labels } from "../../../labels/index.js";
import { catchAsync } from "../../../utils/catchAsync.js";
import { sendResponse } from "../../../utils/sendResponse.js";
import {
  createEarningDeductionCodeService,
  deleteEarningDeductionCodeService,
  earningDeductionCodeListService,
  updateEarningDeductionCodeService,
} from "./earningDeductionCode.service.js";

export const createEarningDeductionCodeController = catchAsync(
  async (req, res) => {
    const userId = req.user.userId;
    const addEarningDeductionCode = await createEarningDeductionCodeService(
      req.body,
      userId,
    );
    sendResponse(res, HTTP_STATUS.CREATED, {
      success: true,
      message: labels.earningDeductionCodeCreatedSuccessfully,
      data: addEarningDeductionCode,
    });
  },
);

export const updateEarningDeductionCodeController = catchAsync(
  async (req, res) => {
    const userId = req.user.userId;
    const updatedEarningDeductionCode = await updateEarningDeductionCodeService(
      req.body,
      userId,
    );
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.earningDeductionCodeUpdatedSuccessfully,
      data: updatedEarningDeductionCode,
    });
  },
);

export const deleteEarningDeductionCodeController = catchAsync(
  async (req, res) => {
    const userId = req.user.userId;
    const deletedEarningDeductionCode = await deleteEarningDeductionCodeService(
      req.body,
      userId,
    );
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.earningDeductionCodeDeletedSuccessfully,
      data: deletedEarningDeductionCode,
    });
  },
);

export const earningDeductionCodeListController = catchAsync(
  async (req, res) => {
    const userId = req.user.userId;
    const records = await earningDeductionCodeListService();
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.earningDeductionCodeFetchedSuccessfully,
      data: records,
    });
  },
);
