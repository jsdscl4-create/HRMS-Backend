import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  bulkCreateTerritoryService,
  createTerritoryService,
  deleteTerritoryService,
  territoryListService,
  updateTerritoryService,
} from "./territory.service.js";

export const createTerritoryController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await createTerritoryService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.territoryCreatedSuccessfully,
    data,
  });
});

export const bulkCreateTerritoryController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await bulkCreateTerritoryService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.territoryBulkCreatedSuccessfully,
    data,
  });
});

export const updateTerritoryController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await updateTerritoryService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.territoryUpdatedSuccessfully,
    data,
  });
});

export const deleteTerritoryController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await deleteTerritoryService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.territoryDeletedSuccessfully,
    data,
  });
});

export const territoryListController = catchAsync(async (_req, res) => {
  const data = await territoryListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.territoryFetchedSuccessfully,
    data,
  });
});
