import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  bulkCreateTownService,
  createTownService,
  deleteTownService,
  townListService,
  updateTownService,
} from "./town.service.js";

export const createTownController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await createTownService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.townCreatedSuccessfully,
    data,
  });
});

export const bulkCreateTownController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await bulkCreateTownService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.townBulkCreatedSuccessfully,
    data,
  });
});

export const updateTownController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await updateTownService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.townUpdatedSuccessfully,
    data,
  });
});

export const deleteTownController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await deleteTownService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.townDeletedSuccessfully,
    data,
  });
});

export const townListController = catchAsync(async (_req, res) => {
  const data = await townListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.townFetchedSuccessfully,
    data,
  });
});
