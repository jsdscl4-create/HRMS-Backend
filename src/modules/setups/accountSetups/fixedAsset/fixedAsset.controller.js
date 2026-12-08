import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  createFixedAssetService,
  depreciationPreviewService,
  fixedAssetDetailService,
  fixedAssetListService,
  postDepreciationService,
} from "./fixedAsset.service.js";

export const createFixedAssetController = catchAsync(async (req, res) => {
  const data = await createFixedAssetService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    status: true,
    success: true,
    message:
      labels.fixedAssetCreatedSuccessfully ||
      "Fixed asset created successfully",
    data,
  });
});

export const fixedAssetListController = catchAsync(async (_req, res) => {
  const data = await fixedAssetListService();
  sendResponse(res, HTTP_STATUS.OK, {
    status: true,
    success: true,
    message: labels.fixedAssetListFetchedSuccessfully || "Fixed assets fetched",
    data,
  });
});

export const fixedAssetDetailController = catchAsync(async (req, res) => {
  const data = await fixedAssetDetailService(req.params.id);
  sendResponse(res, HTTP_STATUS.OK, {
    status: true,
    success: true,
    message:
      labels.fixedAssetDetailFetchedSuccessfully || "Fixed asset fetched",
    data,
  });
});

export const depreciationPreviewController = catchAsync(async (req, res) => {
  const filters = req.filters || req.query || {};
  const data = await depreciationPreviewService({
    postingDate: filters.postingDate || filters.PostingDate || "",
    assetIds: filters.assetIds || [],
  });
  sendResponse(res, HTTP_STATUS.OK, {
    status: true,
    success: true,
    message:
      labels.fixedAssetDepreciationPreviewFetched ||
      "Depreciation preview fetched",
    data,
  });
});

export const postDepreciationController = catchAsync(async (req, res) => {
  const data = await postDepreciationService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.OK, {
    status: true,
    success: true,
    message:
      labels.fixedAssetDepreciationPosted ||
      "Depreciation posted successfully",
    data,
  });
});
