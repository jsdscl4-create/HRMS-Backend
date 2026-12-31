import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { labels } from "../../../labels/index.js";
import { catchAsync } from "../../../utils/catchAsync.js";
import { sendResponse } from "../../../utils/sendResponse.js";
import {
  bulkCreateTransferInService,
  createTransferInService,
  deleteTransferInService,
  postTransferInService,
  receiveTransferInService,
  transferInDetailService,
  transferInListService,
  updateTransferInService,
} from "./transferIn.service.js";

export const createTransferInController = catchAsync(async (req, res) => {
  const data = await createTransferInService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.transferInCreatedSuccessfully,
    data,
  });
});

export const bulkCreateTransferInController = catchAsync(async (req, res) => {
  const data = await bulkCreateTransferInService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.transferInBulkCreatedSuccessfully,
    data,
  });
});

export const postTransferInController = catchAsync(async (req, res) => {
  const data = await postTransferInService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.transferInPostedSuccessfully,
    data,
  });
});

export const receiveTransferInController = catchAsync(async (req, res) => {
  const data = await receiveTransferInService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.transferInReceivedSuccessfully,
    data,
  });
});

export const transferInListController = catchAsync(async (_req, res) => {
  const data = await transferInListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.transferInFetchedSuccessfully,
    data,
  });
});

export const transferInDetailController = catchAsync(async (req, res) => {
  const data = await transferInDetailService(req.params.transferInId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.transferInFetchedSuccessfully,
    data,
  });
});

export const updateTransferInController = catchAsync(async (req, res) => {
  const data = await updateTransferInService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.transferInUpdatedSuccessfully,
    data,
  });
});

export const deleteTransferInController = catchAsync(async (req, res) => {
  const data = await deleteTransferInService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.transferInDeletedSuccessfully,
    data,
  });
});
