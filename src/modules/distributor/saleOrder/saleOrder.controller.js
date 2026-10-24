import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { labels } from "../../../labels/index.js";
import { catchAsync } from "../../../utils/catchAsync.js";
import { sendResponse } from "../../../utils/sendResponse.js";
import {
  createSaleOrderService,
  saleOrderCreditCheckService,
  saleOrderDetailService,
  saleOrderListService,
  updateSaleOrderStatusService,
} from "./saleOrder.service.js";

export const createSaleOrderController = catchAsync(async (req, res) => {
  const data = await createSaleOrderService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.saleOrderCreatedSuccessfully,
    data,
  });
});

export const saleOrderListController = catchAsync(async (_req, res) => {
  const data = await saleOrderListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.saleOrderFetchedSuccessfully,
    data,
  });
});

export const saleOrderDetailController = catchAsync(async (req, res) => {
  const data = await saleOrderDetailService(req.params.saleOrderId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.saleOrderFetchedSuccessfully,
    data,
  });
});

export const updateSaleOrderStatusController = catchAsync(async (req, res) => {
  const data = await updateSaleOrderStatusService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.saleOrderStatusUpdatedSuccessfully,
    data,
  });
});

export const saleOrderCreditCheckController = catchAsync(async (req, res) => {
  const data = await saleOrderCreditCheckService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.saleOrderCreditCheckedSuccessfully,
    data,
  });
});
