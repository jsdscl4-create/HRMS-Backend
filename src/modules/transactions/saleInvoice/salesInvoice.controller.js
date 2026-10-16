import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { labels } from "../../../labels/index.js";
import { catchAsync } from "../../../utils/catchAsync.js";
import { sendResponse } from "../../../utils/sendResponse.js";
import {
  addSalesInvoiceRemarksService,
  bulkCreateSalesInvoiceService,
  bulkPostSalesInvoiceService,
  bulkUnpostSalesInvoiceService,
  createSalesInvoiceService,
  postSalesInvoiceService,
  salesInvoiceDetailService,
  salesInvoiceListService,
  unpostSalesInvoiceService,
  updateSalesInvoiceService,
} from "./salesInvoice.service.js";

export const createSalesInvoiceController = catchAsync(async (req, res) => {
  const data = await createSalesInvoiceService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.salesInvoiceCreatedSuccessfully,
    data,
  });
});

export const bulkCreateSalesInvoiceController = catchAsync(async (req, res) => {
  const data = await bulkCreateSalesInvoiceService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.CREATED, {
    success: true,
    message: labels.salesInvoiceBulkCreatedSuccessfully,
    data,
  });
});

export const updateSalesInvoiceController = catchAsync(async (req, res) => {
  const data = await updateSalesInvoiceService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.salesInvoiceUpdatedSuccessfully,
    data,
  });
});

export const postSalesInvoiceController = catchAsync(async (req, res) => {
  const data = await postSalesInvoiceService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.salesInvoicePostedSuccessfully,
    data,
  });
});

export const bulkPostSalesInvoiceController = catchAsync(async (req, res) => {
  const data = await bulkPostSalesInvoiceService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.salesInvoiceBulkPostedSuccessfully,
    data,
  });
});

export const unpostSalesInvoiceController = catchAsync(async (req, res) => {
  const data = await unpostSalesInvoiceService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.salesInvoiceUnpostedSuccessfully,
    data,
  });
});

export const bulkUnpostSalesInvoiceController = catchAsync(async (req, res) => {
  const data = await bulkUnpostSalesInvoiceService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.salesInvoiceBulkUnpostedSuccessfully,
    data,
  });
});

export const salesInvoiceListController = catchAsync(async (_req, res) => {
  const data = await salesInvoiceListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.salesInvoiceFetchedSuccessfully,
    data,
  });
});

export const salesInvoiceDetailController = catchAsync(async (req, res) => {
  const data = await salesInvoiceDetailService(req.params.salesInvoiceId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.salesInvoiceFetchedSuccessfully,
    data,
  });
});

export const addSalesInvoiceRemarksController = catchAsync(async (req, res) => {
  const data = await addSalesInvoiceRemarksService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.salesInvoiceRemarksUpdatedSuccessfully,
    data,
  });
});
