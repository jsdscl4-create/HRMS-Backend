import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  bulkCreateSkuService,
  createSkuService,
  deleteSkuService,
  skuListService,
  skuOptionsService,
  updateSkuService,
} from "./sku.service.js";

export const createSkuController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const addSku = await createSkuService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.skuCreatedSuccessfully,
    data: addSku,
  });
});

export const bulkCreateSkuController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const addedSkus = await bulkCreateSkuService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.skusBulkCreatedSuccessfully,
    data: addedSkus,
  });
});

export const updateSkuController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const updatedSku = await updateSkuService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.skuUpdatedSuccessfully,
    data: updatedSku,
  });
});

export const deleteSkuController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const deletedSku = await deleteSkuService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.skuDeletedSuccessfully,
    data: deletedSku,
  });
});

export const skuListController = catchAsync(async (_req, res) => {
  const skus = await skuListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.skuFetchedSuccessfully,
    data: skus,
  });
});

export const skuOptionsController = catchAsync(async (req, res) => {
  const skus = await skuOptionsService({
    search: req.query.search ?? req.query.q,
    limit: req.query.limit,
    isForSND: req.query.isForSND,
  });
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.skuFetchedSuccessfully,
    data: skus,
  });
});
