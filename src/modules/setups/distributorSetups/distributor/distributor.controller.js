import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  bulkCreateDistributorService,
  createDistributorService,
  deleteDistributorService,
  distributorListService,
  distributorOptionsService,
  updateDistributorService,
} from "./distributor.service.js";

export const createDistributorController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await createDistributorService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.distributorCreatedSuccessfully,
    data,
  });
});

export const bulkCreateDistributorController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await bulkCreateDistributorService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.distributorBulkCreatedSuccessfully,
    data,
  });
});

export const updateDistributorController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await updateDistributorService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.distributorUpdatedSuccessfully,
    data,
  });
});

export const deleteDistributorController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await deleteDistributorService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.distributorDeletedSuccessfully,
    data,
  });
});

export const distributorListController = catchAsync(async (_req, res) => {
  const data = await distributorListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.distributorFetchedSuccessfully,
    data,
  });
});

export const distributorOptionsController = catchAsync(async (req, res) => {
  const data = await distributorOptionsService({
    search: req.query.search ?? req.query.q,
    limit: req.query.limit,
  });
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.distributorFetchedSuccessfully,
    data,
  });
});
