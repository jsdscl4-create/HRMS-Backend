import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  bulkCreateMasterSkuService,
  createMasterSkuService,
  deleteMasterSkuService,
  masterSkuListService,
  updateMasterSkuService,
} from "./masterSku.service.js";

export const createMasterSkuController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const addMasterSku = await createMasterSkuService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.masterSkuCreatedSuccessfully,
    data: addMasterSku,
  });
});

export const bulkCreateMasterSkuController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const addedMasterSkus = await bulkCreateMasterSkuService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.masterSkusBulkCreatedSuccessfully,
    data: addedMasterSkus,
  });
});

export const updateMasterSkuController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const updatedMasterSku = await updateMasterSkuService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.masterSkuUpdatedSuccessfully,
    data: updatedMasterSku,
  });
});

export const deleteMasterSkuController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const deletedMasterSku = await deleteMasterSkuService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.masterSkuDeletedSuccessfully,
    data: deletedMasterSku,
  });
});

export const masterSkuListController = catchAsync(async (_req, res) => {
  const masterSkus = await masterSkuListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.masterSkuFetchedSuccessfully,
    data: masterSkus,
  });
});
