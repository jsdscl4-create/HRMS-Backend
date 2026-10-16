import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { labels } from "../../../labels/index.js";
import { catchAsync } from "../../../utils/catchAsync.js";
import { sendResponse } from "../../../utils/sendResponse.js";
import {
  bulkCreatePurchaseReturnService,
  bulkPostPurchaseReturnService,
  bulkUnpostPurchaseReturnService,
  createPurchaseReturnService,
  deletePurchaseReturnService,
  postPurchaseReturnService,
  purchaseReturnDetailService,
  purchaseReturnListService,
  unpostPurchaseReturnService,
} from "./purchaseReturn.service.js";

export const createPurchaseReturnController = catchAsync(async (req, res) => {
  const data = await createPurchaseReturnService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.purchaseReturnCreatedSuccessfully,
    data,
  });
});

export const bulkCreatePurchaseReturnController = catchAsync(
  async (req, res) => {
    const data = await bulkCreatePurchaseReturnService(
      req.body,
      req.user?.userId,
    );
    sendResponse(res, HTTP_STATUS.CREATED, {
      success: true,
      message: labels.purchaseReturnBulkCreatedSuccessfully,
      data,
    });
  },
);

export const postPurchaseReturnController = catchAsync(async (req, res) => {
  const data = await postPurchaseReturnService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.purchaseReturnPostedSuccessfully,
    data,
  });
});

export const bulkPostPurchaseReturnController = catchAsync(async (req, res) => {
  const data = await bulkPostPurchaseReturnService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.purchaseReturnBulkPostedSuccessfully,
    data,
  });
});

export const unpostPurchaseReturnController = catchAsync(async (req, res) => {
  const data = await unpostPurchaseReturnService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.purchaseReturnUnpostedSuccessfully,
    data,
  });
});

export const bulkUnpostPurchaseReturnController = catchAsync(
  async (req, res) => {
    const data = await bulkUnpostPurchaseReturnService(req.body);
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.purchaseReturnBulkUnpostedSuccessfully,
      data,
    });
  },
);

export const deletePurchaseReturnController = catchAsync(async (req, res) => {
  const data = await deletePurchaseReturnService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.purchaseReturnDeletedSuccessfully,
    data,
  });
});

export const purchaseReturnListController = catchAsync(async (_req, res) => {
  const data = await purchaseReturnListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.purchaseReturnFetchedSuccessfully,
    data,
  });
});

export const purchaseReturnDetailController = catchAsync(async (req, res) => {
  const data = await purchaseReturnDetailService(req.params.purchaseReturnId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.purchaseReturnFetchedSuccessfully,
    data,
  });
});
