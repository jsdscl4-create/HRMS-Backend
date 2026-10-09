import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  brandListService,
  bulkCreateBrandService,
  createBrandService,
  deleteBrandService,
  updateBrandService,
} from "./brand.service.js";

export const createBrandController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const addBrand = await createBrandService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.brandCreatedSuccessfully,
    data: addBrand,
  });
});

export const bulkCreateBrandController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const addedBrands = await bulkCreateBrandService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.brandsBulkCreatedSuccessfully,
    data: addedBrands,
  });
});

export const updateBrandController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const updatedBrand = await updateBrandService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.brandUpdatedSuccessfully,
    data: updatedBrand,
  });
});

export const deleteBrandController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const deletedBrand = await deleteBrandService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.brandDeletedSuccessfully,
    data: deletedBrand,
  });
});

export const brandListController = catchAsync(async (_req, res) => {
  const brands = await brandListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.brandFetchedSuccessfully,
    data: brands,
  });
});
