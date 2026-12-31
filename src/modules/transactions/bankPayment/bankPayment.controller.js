import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { labels } from "../../../labels/index.js";
import { catchAsync } from "../../../utils/catchAsync.js";
import { sendResponse } from "../../../utils/sendResponse.js";
import {
  bankPaymentDetailService,
  bankPaymentListService,
  createBankPaymentService,
  deleteBankPaymentService,
  postBankPaymentService,
  unpostBankPaymentService,
  updateBankPaymentService,
} from "./bankPayment.service.js";

export const createBankPaymentController = catchAsync(async (req, res) => {
  const data = await createBankPaymentService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.bankPaymentCreatedSuccessfully,
    data,
  });
});

export const updateBankPaymentController = catchAsync(async (req, res) => {
  const data = await updateBankPaymentService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.bankPaymentUpdatedSuccessfully,
    data,
  });
});

export const postBankPaymentController = catchAsync(async (req, res) => {
  const data = await postBankPaymentService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.bankPaymentPostedSuccessfully,
    data,
  });
});

export const unpostBankPaymentController = catchAsync(async (req, res) => {
  const data = await unpostBankPaymentService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.bankPaymentUnpostedSuccessfully,
    data,
  });
});

export const deleteBankPaymentController = catchAsync(async (req, res) => {
  const data = await deleteBankPaymentService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.bankPaymentDeletedSuccessfully,
    data,
  });
});

export const bankPaymentListController = catchAsync(async (req, res) => {
  const result = await bankPaymentListService(req.query || {});
  if (Array.isArray(result)) {
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.bankPaymentFetchedSuccessfully,
      data: result,
    });
    return;
  }
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.bankPaymentFetchedSuccessfully,
    data: result.data,
    total: result.total,
    page: result.page,
    limit: result.limit,
  });
});

export const bankPaymentDetailController = catchAsync(async (req, res) => {
  const data = await bankPaymentDetailService(req.params.bankPaymentId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.bankPaymentFetchedSuccessfully,
    data,
  });
});
