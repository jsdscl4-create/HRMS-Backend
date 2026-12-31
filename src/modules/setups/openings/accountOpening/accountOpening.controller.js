import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  accountOpeningDetailService,
  accountOpeningListService,
  createAccountOpeningService,
  deleteAccountOpeningService,
  saveSundryCreditorAccountOpeningService,
  updateAccountOpeningService,
} from "./accountOpening.service.js";

export const createAccountOpeningController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const record = await createAccountOpeningService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.accountOpeningCreatedSuccessfully,
    data: record,
  });
});

export const updateAccountOpeningController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const record = await updateAccountOpeningService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.accountOpeningUpdatedSuccessfully,
    data: record,
  });
});

export const deleteAccountOpeningController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const record = await deleteAccountOpeningService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.accountOpeningDeletedSuccessfully,
    data: record,
  });
});

export const saveSundryCreditorAccountOpeningController = catchAsync(
  async (req, res) => {
    const userId = req.user?.userId;
    const result = await saveSundryCreditorAccountOpeningService(
      req.body,
      userId,
    );
    sendResponse(res, result.created ? HTTP_STATUS.CREATED : HTTP_STATUS.OK, {
      success: true,
      message: labels.accountOpeningSundrySavedSuccessfully,
      data: result.record,
    });
  },
);

export const accountOpeningListController = catchAsync(async (req, res) => {
  const records = await accountOpeningListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.accountOpeningFetchedSuccessfully,
    data: records,
  });
});

export const accountOpeningDetailController = catchAsync(async (req, res) => {
  const record = await accountOpeningDetailService(req.params.id);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.accountOpeningFetchedSuccessfully,
    data: record,
  });
});
