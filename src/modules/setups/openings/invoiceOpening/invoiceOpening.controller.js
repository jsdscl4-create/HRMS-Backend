import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  createInvoiceOpeningService,
  deleteInvoiceOpeningService,
  invoiceOpeningDetailService,
  invoiceOpeningListService,
  invoiceOpeningRemainingService,
  updateInvoiceOpeningService,
} from "./invoiceOpening.service.js";

export const createInvoiceOpeningController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const result = await createInvoiceOpeningService(req.body, userId);
  sendResponse(res, result.created ? HTTP_STATUS.CREATED : HTTP_STATUS.OK, {
    success: true,
    message: result.created
      ? labels.invoiceOpeningCreatedSuccessfully
      : labels.invoiceOpeningAppendedSuccessfully,
    data: result.record,
  });
});

export const updateInvoiceOpeningController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const record = await updateInvoiceOpeningService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.invoiceOpeningUpdatedSuccessfully,
    data: record,
  });
});

export const deleteInvoiceOpeningController = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  const record = await deleteInvoiceOpeningService(req.body, userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.invoiceOpeningDeletedSuccessfully,
    data: record,
  });
});

export const invoiceOpeningListController = catchAsync(async (req, res) => {
  const records = await invoiceOpeningListService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.invoiceOpeningFetchedSuccessfully,
    data: records,
  });
});

export const invoiceOpeningRemainingController = catchAsync(async (req, res) => {
  const lines = await invoiceOpeningRemainingService();
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.invoiceOpeningRemainingFetchedSuccessfully,
    data: lines,
  });
});

export const invoiceOpeningDetailController = catchAsync(async (req, res) => {
  const record = await invoiceOpeningDetailService(req.params.id);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.invoiceOpeningFetchedSuccessfully,
    data: record,
  });
});
