import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  totalProductByStoreService,
  totalProductListService,
  totalProductUpdateRateService,
} from "./totalProduct.service.js";

export const totalProductListController = catchAsync(async (_req, res) => {
  const data = await totalProductListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.totalProductFetchedSuccessfully,
    data,
  });
});

/**
 * Legacy: GET /TotalProduct/byStore/:Store
 * Store = comma-separated store ids (optional). Empty → all rows.
 */
export const totalProductByStoreController = catchAsync(async (req, res) => {
  const storeParam =
    req.params.Store ||
    req.params.StoreIds ||
    req.query.stores ||
    req.query.Store ||
    "";
  const data = await totalProductByStoreService(String(storeParam));
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.totalProductFetchedSuccessfully,
    data,
  });
});

export const totalProductUpdateRateController = catchAsync(async (req, res) => {
  const data = await totalProductUpdateRateService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.totalProductRateUpdatedSuccessfully,
    data,
  });
});
