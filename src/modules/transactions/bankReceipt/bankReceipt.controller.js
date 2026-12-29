import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { labels } from "../../../labels/index.js";
import { catchAsync } from "../../../utils/catchAsync.js";
import { sendResponse } from "../../../utils/sendResponse.js";
import {
  bankReceiptDetailService,
  bankReceiptListService,
  createBankReceiptService,
  postBankReceiptService,
  unpostBankReceiptService,
  updateBankReceiptService,
} from "./bankReceipt.service.js";

export const createBankReceiptController = catchAsync(async (req, res) => {
  const data = await createBankReceiptService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.bankReceiptCreatedSuccessfully,
    data,
  });
});

export const updateBankReceiptController = catchAsync(async (req, res) => {
  const data = await updateBankReceiptService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.bankReceiptUpdatedSuccessfully,
    data,
  });
});

export const postBankReceiptController = catchAsync(async (req, res) => {
  const data = await postBankReceiptService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.bankReceiptPostedSuccessfully,
    data,
  });
});

export const unpostBankReceiptController = catchAsync(async (req, res) => {
  const data = await unpostBankReceiptService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.bankReceiptUnpostedSuccessfully,
    data,
  });
});

export const bankReceiptListController = catchAsync(async (req, res) => {
  const result = await bankReceiptListService(req.query || {});
  if (Array.isArray(result)) {
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.bankReceiptFetchedSuccessfully,
      data: result,
    });
    return;
  }
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.bankReceiptFetchedSuccessfully,
    data: result.data,
    total: result.total,
    page: result.page,
    limit: result.limit,
  });
});

export const bankReceiptDetailController = catchAsync(async (req, res) => {
  const data = await bankReceiptDetailService(req.params.bankReceiptId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.bankReceiptFetchedSuccessfully,
    data,
  });
});
