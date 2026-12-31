import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  createSlabService,
  deleteSlabService,
  slabListService,
  updateSlabService,
} from "./slab.service.js";

export const createSlabController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const addSlab = await createSlabService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.slabCreatedSuccessfully,
    data: addSlab,
  });
});

export const updateSlabController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const updatedSlab = await updateSlabService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.slabUpdatedSuccessfully,
    data: updatedSlab,
  });
});

export const deleteSlabController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const deletedSlab = await deleteSlabService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.slabDeletedSuccessfully,
    data: deletedSlab,
  });
});

export const slabListController = catchAsync(async (_req, res) => {
  const slabs = await slabListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.slabFetchedSuccessfully,
    data: slabs,
  });
});
