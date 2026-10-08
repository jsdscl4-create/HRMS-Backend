import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  createStoreService,
  deleteStoreService,
  storeListService,
  updateStoreService,
} from "./store.service.js";

export const createStoreController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const addStore = await createStoreService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.storeCreatedSuccessfully,
    data: addStore,
  });
});

export const updateStoreController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const updatedStore = await updateStoreService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.storeUpdatedSuccessfully,
    data: updatedStore,
  });
});

export const deleteStoreController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const deletedStore = await deleteStoreService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.storeDeletedSuccessfully,
    data: deletedStore,
  });
});

export const storeListController = catchAsync(async (_req, res) => {
  const stores = await storeListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.storeFetchedSuccessfully,
    data: stores,
  });
});
