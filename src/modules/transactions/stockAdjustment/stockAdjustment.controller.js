import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { labels } from "../../../labels/index.js";
import { catchAsync } from "../../../utils/catchAsync.js";
import { sendResponse } from "../../../utils/sendResponse.js";
import {
  bulkPostStockAdjustmentService,
  bulkUnpostStockAdjustmentService,
  createStockAdjustmentService,
  deleteStockAdjustmentService,
  stockAdjustmentDetailService,
  stockAdjustmentListService,
  updateStockAdjustmentService,
} from "./stockAdjustment.service.js";

export const createStockAdjustmentController = catchAsync(async (req, res) => {
  const data = await createStockAdjustmentService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.stockAdjustmentCreatedSuccessfully,
    data,
  });
});

export const updateStockAdjustmentController = catchAsync(async (req, res) => {
  const data = await updateStockAdjustmentService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.stockAdjustmentUpdatedSuccessfully,
    data,
  });
});

export const deleteStockAdjustmentController = catchAsync(async (req, res) => {
  const data = await deleteStockAdjustmentService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.stockAdjustmentDeletedSuccessfully,
    data,
  });
});

export const stockAdjustmentListController = catchAsync(async (_req, res) => {
  const data = await stockAdjustmentListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.stockAdjustmentFetchedSuccessfully,
    data,
  });
});

export const stockAdjustmentDetailController = catchAsync(async (req, res) => {
  const data = await stockAdjustmentDetailService(
    req.params.stockAdjustmentId,
  );
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.stockAdjustmentFetchedSuccessfully,
    data,
  });
});

export const bulkPostStockAdjustmentController = catchAsync(
  async (req, res) => {
    const data = await bulkPostStockAdjustmentService(req.body);
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.stockAdjustmentPostedSuccessfully,
      data,
    });
  },
);

export const bulkUnpostStockAdjustmentController = catchAsync(
  async (req, res) => {
    const data = await bulkUnpostStockAdjustmentService(req.body);
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.stockAdjustmentUnpostedSuccessfully,
      data,
    });
  },
);
