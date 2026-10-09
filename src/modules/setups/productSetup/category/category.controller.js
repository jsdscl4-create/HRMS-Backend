import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  bulkCreateCategoryService,
  categoryListService,
  createCategoryService,
  deleteCategoryService,
  updateCategoryService,
} from "./category.service.js";

export const createCategoryController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const addCategory = await createCategoryService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.categoryCreatedSuccessfully,
    data: addCategory,
  });
});

export const bulkCreateCategoryController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const addedCategories = await bulkCreateCategoryService(req.body, userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.categoriesBulkCreatedSuccessfully,
    data: addedCategories,
  });
});

export const updateCategoryController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const updatedCategory = await updateCategoryService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.categoryUpdatedSuccessfully,
    data: updatedCategory,
  });
});

export const deleteCategoryController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const deletedCategory = await deleteCategoryService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.categoryDeletedSuccessfully,
    data: deletedCategory,
  });
});

export const categoryListController = catchAsync(async (_req, res) => {
  const categories = await categoryListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.categoryFetchedSuccessfully,
    data: categories,
  });
});
