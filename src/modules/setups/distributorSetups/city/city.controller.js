import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  bulkCreateCityService,
  cityListService,
  createCityService,
  deleteCityService,
  updateCityService,
} from "./city.service.js";

export const createCityController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await createCityService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.cityCreatedSuccessfully,
    data,
  });
});

export const bulkCreateCityController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await bulkCreateCityService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.cityBulkCreatedSuccessfully,
    data,
  });
});

export const updateCityController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await updateCityService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.cityUpdatedSuccessfully,
    data,
  });
});

export const deleteCityController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const data = await deleteCityService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.cityDeletedSuccessfully,
    data,
  });
});

export const cityListController = catchAsync(async (_req, res) => {
  const data = await cityListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.cityFetchedSuccessfully,
    data,
  });
});
