import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { labels } from "../../../labels/index.js";
import { catchAsync } from "../../../utils/catchAsync.js";
import { sendResponse } from "../../../utils/sendResponse.js";
import {
  createPurchaseInvoiceService,
  postPurchaseInvoiceService,
  purchaseInvoiceDetailService,
  purchaseInvoiceListService,
  purchaseInvoiceVoucherService,
  unpostPurchaseInvoiceService,
  updatePurchaseInvoiceService,
} from "./purchaseInvoice.service.js";

export const createPurchaseInvoiceController = catchAsync(async (req, res) => {
  const data = await createPurchaseInvoiceService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.purchaseInvoiceCreatedSuccessfully,
    data,
  });
});

export const updatePurchaseInvoiceController = catchAsync(async (req, res) => {
  const data = await updatePurchaseInvoiceService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.purchaseInvoiceUpdatedSuccessfully,
    data,
  });
});

export const postPurchaseInvoiceController = catchAsync(async (req, res) => {
  const data = await postPurchaseInvoiceService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.purchaseInvoicePostedSuccessfully,
    data,
  });
});

export const unpostPurchaseInvoiceController = catchAsync(async (req, res) => {
  const data = await unpostPurchaseInvoiceService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.purchaseInvoiceUnpostedSuccessfully,
    data,
  });
});

export const purchaseInvoiceListController = catchAsync(async (_req, res) => {
  const data = await purchaseInvoiceListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.purchaseInvoiceFetchedSuccessfully,
    data,
  });
});

export const purchaseInvoiceDetailController = catchAsync(async (req, res) => {
  const data = await purchaseInvoiceDetailService(req.params.purchaseInvoiceId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.purchaseInvoiceFetchedSuccessfully,
    data,
  });
});

export const purchaseInvoiceVoucherController = catchAsync(async (req, res) => {
  const data = await purchaseInvoiceVoucherService(req.params.voucherRef);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.purchaseInvoiceVoucherFetchedSuccessfully,
    data,
  });
});
