import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { labels } from "../../../labels/index.js";
import { catchAsync } from "../../../utils/catchAsync.js";
import { sendResponse } from "../../../utils/sendResponse.js";
import {
  cashPaymentDetailService,
  cashPaymentListService,
  createCashPaymentService,
  deleteCashPaymentService,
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
  const data = await updateCashPaymentService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.cashPaymentUpdatedSuccessfully,
    data,
  });
});

export const deleteCashPaymentController = catchAsync(async (req, res) => {
  const data = await deleteCashPaymentService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.cashPaymentDeletedSuccessfully,
    data,
  });
});

export const cashPaymentListController = catchAsync(async (_req, res) => {
  const data = await cashPaymentListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.cashPaymentFetchedSuccessfully,
    data,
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
