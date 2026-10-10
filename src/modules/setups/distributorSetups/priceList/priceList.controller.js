import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  createPriceListService,
  priceListListService,
  updatePriceListService,
} from "./priceList.service.js";

export const createPriceListController = catchAsync(async (req, res) => {
  const data = await createPriceListService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.priceListCreatedSuccessfully,
    data,
  });
});

export const updatePriceListController = catchAsync(async (req, res) => {
  const data = await updatePriceListService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.priceListUpdatedSuccessfully,
    data,
  });
});

export const priceListListController = catchAsync(async (_req, res) => {
  const data = await priceListListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.priceListFetchedSuccessfully,
    data,
  });
});
