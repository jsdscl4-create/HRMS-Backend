import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  bulkCreateDistributorZsmService,
  createDistributorZsmService,
  deleteDistributorZsmService,
  distributorZsmListService,
  updateDistributorZsmService,
} from "./distributorZsm.service.js";

export const createDistributorZsmController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await createDistributorZsmService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.distributorZsmCreatedSuccessfully,
    data,
  });
});

export const bulkCreateDistributorZsmController = catchAsync(
  async (req, res) => {
    const userId = req.user?.userId;
    const data = await bulkCreateDistributorZsmService(req.body, userId);
    sendResponse(res, HTTP_STATUS.CREATED, {
      success: true,
      message: labels.distributorZsmBulkCreatedSuccessfully,
      data,
    });
  },
);

export const updateDistributorZsmController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await updateDistributorZsmService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.distributorZsmUpdatedSuccessfully,
    data,
  });
});

export const deleteDistributorZsmController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await deleteDistributorZsmService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.distributorZsmDeletedSuccessfully,
    data,
  });
});

export const distributorZsmListController = catchAsync(async (_req, res) => {
  const data = await distributorZsmListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.distributorZsmFetchedSuccessfully,
    data,
  });
});
