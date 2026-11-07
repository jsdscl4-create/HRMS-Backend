import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { labels } from "../../../labels/index.js";
import { catchAsync } from "../../../utils/catchAsync.js";
import { sendResponse } from "../../../utils/sendResponse.js";
import {
  bulkCreateTransferOutService,
  bulkPostTransferOutService,
  bulkUnpostTransferOutService,
  createTransferOutService,
  deleteTransferOutService,
  postTransferOutService,
  transferOutDetailService,
  transferOutListService,
  unpostTransferOutService,
  updateTransferOutService,
} from "./transferOut.service.js";

export const createTransferOutController = catchAsync(async (req, res) => {
  const data = await createTransferOutService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.transferOutCreatedSuccessfully,
    data,
  });
});

export const bulkCreateTransferOutController = catchAsync(async (req, res) => {
  const data = await bulkCreateTransferOutService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.transferOutBulkCreatedSuccessfully,
    data,
  });
});

export const postTransferOutController = catchAsync(async (req, res) => {
  const data = await postTransferOutService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.transferOutPostedSuccessfully,
    data,
  });
});

export const bulkPostTransferOutController = catchAsync(async (req, res) => {
  const data = await bulkPostTransferOutService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.transferOutBulkPostedSuccessfully,
    data,
  });
});

export const transferOutListController = catchAsync(async (_req, res) => {
  const data = await transferOutListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.transferOutFetchedSuccessfully,
    data,
  });
});

export const transferOutDetailController = catchAsync(async (req, res) => {
  const data = await transferOutDetailService(req.params.transferOutId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.transferOutFetchedSuccessfully,
    data,
  });
});

export const updateTransferOutController = catchAsync(async (req, res) => {
  const data = await updateTransferOutService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.transferOutUpdatedSuccessfully,
    data,
  });
});

export const deleteTransferOutController = catchAsync(async (req, res) => {
  const data = await deleteTransferOutService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.transferOutDeletedSuccessfully,
    data,
  });
});

export const unpostTransferOutController = catchAsync(async (req, res) => {
  const data = await unpostTransferOutService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.transferOutUnpostedSuccessfully,
    data,
  });
});

export const bulkUnpostTransferOutController = catchAsync(async (req, res) => {
  const data = await bulkUnpostTransferOutService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.transferOutBulkUnpostedSuccessfully,
    data,
  });
});
