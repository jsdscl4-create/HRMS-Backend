import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { labels } from "../../../labels/index.js";
import { catchAsync } from "../../../utils/catchAsync.js";
import { sendResponse } from "../../../utils/sendResponse.js";
import {
  cashReceiptDetailService,
  cashReceiptListService,
  createCashReceiptService,
  deleteCashReceiptService,
  postCashReceiptService,
  unpostCashReceiptService,
  updateCashReceiptService,
} from "./cashReceipt.service.js";

export const createCashReceiptController = catchAsync(async (req, res) => {
  const data = await createCashReceiptService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.cashReceiptCreatedSuccessfully,
    data,
  });
});

export const updateCashReceiptController = catchAsync(async (req, res) => {
  const data = await updateCashReceiptService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.cashReceiptUpdatedSuccessfully,
    data,
  });
});

export const postCashReceiptController = catchAsync(async (req, res) => {
  const data = await postCashReceiptService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.cashReceiptPostedSuccessfully,
    data,
  });
});

export const unpostCashReceiptController = catchAsync(async (req, res) => {
  const data = await unpostCashReceiptService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.cashReceiptUnpostedSuccessfully,
    data,
  });
});

export const deleteCashReceiptController = catchAsync(async (req, res) => {
  const data = await deleteCashReceiptService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.cashReceiptDeletedSuccessfully,
    data,
  });
});

export const cashReceiptListController = catchAsync(async (req, res) => {
  const result = await cashReceiptListService(req.query || {});
  if (Array.isArray(result)) {
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.cashReceiptFetchedSuccessfully,
      data: result,
    });
    return;
  }
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.cashReceiptFetchedSuccessfully,
    data: result.data,
    total: result.total,
    page: result.page,
    limit: result.limit,
  });
});

export const cashReceiptDetailController = catchAsync(async (req, res) => {
  const data = await cashReceiptDetailService(req.params.cashReceiptId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.cashReceiptFetchedSuccessfully,
    data,
  });
});
