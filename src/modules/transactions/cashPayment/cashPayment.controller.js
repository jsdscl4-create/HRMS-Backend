import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { labels } from "../../../labels/index.js";
import { catchAsync } from "../../../utils/catchAsync.js";
import { sendResponse } from "../../../utils/sendResponse.js";
import {
  cashPaymentDetailService,
  cashPaymentListService,
  createCashPaymentService,
  deleteCashPaymentService,
  postCashPaymentService,
  unpostCashPaymentService,
  updateCashPaymentService,
} from "./cashPayment.service.js";

export const createCashPaymentController = catchAsync(async (req, res) => {
  const data = await createCashPaymentService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.cashPaymentCreatedSuccessfully,
    data,
  });
});

export const updateCashPaymentController = catchAsync(async (req, res) => {
  const data = await updateCashPaymentService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.cashPaymentUpdatedSuccessfully,
    data,
  });
});

export const postCashPaymentController = catchAsync(async (req, res) => {
  const data = await postCashPaymentService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.cashPaymentPostedSuccessfully,
    data,
  });
});

export const unpostCashPaymentController = catchAsync(async (req, res) => {
  const data = await unpostCashPaymentService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.cashPaymentUnpostedSuccessfully,
    data,
  });
});

export const deleteCashPaymentController = catchAsync(async (req, res) => {
  const data = await deleteCashPaymentService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.cashPaymentDeletedSuccessfully,
    data,
  });
});

export const cashPaymentListController = catchAsync(async (req, res) => {
  const result = await cashPaymentListService(req.query || {});
  if (Array.isArray(result)) {
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.cashPaymentFetchedSuccessfully,
      data: result,
    });
    return;
  }
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.cashPaymentFetchedSuccessfully,
    data: result.data,
    total: result.total,
    page: result.page,
    limit: result.limit,
  });
});

export const cashPaymentDetailController = catchAsync(async (req, res) => {
  const data = await cashPaymentDetailService(req.params.cashPaymentId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.cashPaymentFetchedSuccessfully,
    data,
  });
});
