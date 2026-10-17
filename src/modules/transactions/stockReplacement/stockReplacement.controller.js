import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { labels } from "../../../labels/index.js";
import { catchAsync } from "../../../utils/catchAsync.js";
import { sendResponse } from "../../../utils/sendResponse.js";
import {
  createStockReplacementService,
  deleteStockReplacementService,
  stockReplacementDetailService,
  stockReplacementListService,
  updateStockReplacementService,
} from "./stockReplacement.service.js";

export const createStockReplacementController = catchAsync(async (req, res) => {
  const data = await createStockReplacementService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.stockReplacementCreatedSuccessfully,
    data,
  });
});

export const updateStockReplacementController = catchAsync(async (req, res) => {
  const data = await updateStockReplacementService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.stockReplacementUpdatedSuccessfully,
    data,
  });
});

export const deleteStockReplacementController = catchAsync(async (req, res) => {
  const data = await deleteStockReplacementService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.stockReplacementDeletedSuccessfully,
    data,
  });
});

export const stockReplacementListController = catchAsync(async (_req, res) => {
  const data = await stockReplacementListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.stockReplacementFetchedSuccessfully,
    data,
  });
});

export const stockReplacementDetailController = catchAsync(async (req, res) => {
  const data = await stockReplacementDetailService(
    req.params.stockReplacementId,
  );
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.stockReplacementFetchedSuccessfully,
    data,
  });
});
