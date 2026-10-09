import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  bulkCreateOrderBookerService,
  createOrderBookerService,
  deleteOrderBookerService,
  orderBookerListService,
  updateOrderBookerService,
} from "./orderBooker.service.js";

export const createOrderBookerController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await createOrderBookerService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.orderBookerCreatedSuccessfully,
    data,
  });
});

export const bulkCreateOrderBookerController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await bulkCreateOrderBookerService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.orderBookerBulkCreatedSuccessfully,
    data,
  });
});

export const updateOrderBookerController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await updateOrderBookerService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.orderBookerUpdatedSuccessfully,
    data,
  });
});

export const deleteOrderBookerController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await deleteOrderBookerService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.orderBookerDeletedSuccessfully,
    data,
  });
});

export const orderBookerListController = catchAsync(async (_req, res) => {
  const data = await orderBookerListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.orderBookerFetchedSuccessfully,
    data,
  });
});
