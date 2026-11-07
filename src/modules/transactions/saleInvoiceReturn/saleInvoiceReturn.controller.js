import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { labels } from "../../../labels/index.js";
import { catchAsync } from "../../../utils/catchAsync.js";
import { sendResponse } from "../../../utils/sendResponse.js";
import {
  bulkCreateSalesInvoiceReturnService,
  bulkPostSalesInvoiceReturnService,
  bulkUnpostSalesInvoiceReturnService,
  createSalesInvoiceReturnService,
  deleteSalesInvoiceReturnService,
  postSalesInvoiceReturnService,
  salesInvoiceReturnDetailService,
  salesInvoiceReturnListService,
  unpostSalesInvoiceReturnService,
  updateSalesInvoiceReturnService,
} from "./saleInvoiceReturn.service.js";

export const createSalesInvoiceReturnController = catchAsync(
  async (req, res) => {
    const data = await createSalesInvoiceReturnService(
      req.body,
      req.user?.userId,
    );
    sendResponse(res, HTTP_STATUS.CREATED, {
      success: true,
      message: labels.salesInvoiceReturnCreatedSuccessfully,
      data,
    });
  },
);

export const bulkCreateSalesInvoiceReturnController = catchAsync(
  async (req, res) => {
    const data = await bulkCreateSalesInvoiceReturnService(
      req.body,
      req.user?.userId,
    );
    sendResponse(res, HTTP_STATUS.CREATED, {
      success: true,
      message: labels.salesInvoiceReturnBulkCreatedSuccessfully,
      data,
    });
  },
);

export const updateSalesInvoiceReturnController = catchAsync(
  async (req, res) => {
    const data = await updateSalesInvoiceReturnService(req.body);
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.salesInvoiceReturnUpdatedSuccessfully,
      data,
    });
  },
);

export const postSalesInvoiceReturnController = catchAsync(async (req, res) => {
  const data = await postSalesInvoiceReturnService(req.body, req.user?.userId);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.salesInvoiceReturnPostedSuccessfully,
    data,
  });
});

export const bulkPostSalesInvoiceReturnController = catchAsync(
  async (req, res) => {
    const data = await bulkPostSalesInvoiceReturnService(
      req.body,
      req.user?.userId,
    );
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.salesInvoiceReturnBulkPostedSuccessfully,
      data,
    });
  },
);

export const unpostSalesInvoiceReturnController = catchAsync(
  async (req, res) => {
    const data = await unpostSalesInvoiceReturnService(req.body);
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.salesInvoiceReturnUnpostedSuccessfully,
      data,
    });
  },
);

export const bulkUnpostSalesInvoiceReturnController = catchAsync(
  async (req, res) => {
    const data = await bulkUnpostSalesInvoiceReturnService(req.body);
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.salesInvoiceReturnBulkUnpostedSuccessfully,
      data,
    });
  },
);

export const salesInvoiceReturnListController = catchAsync(
  async (_req, res) => {
    const data = await salesInvoiceReturnListService();
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.salesInvoiceReturnFetchedSuccessfully,
      data,
    });
  },
);

export const salesInvoiceReturnDetailController = catchAsync(
  async (req, res) => {
    const data = await salesInvoiceReturnDetailService(
      req.params.salesInvoiceReturnId,
    );
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.salesInvoiceReturnFetchedSuccessfully,
      data,
    });
  },
);

export const deleteSalesInvoiceReturnController = catchAsync(
  async (req, res) => {
    const data = await deleteSalesInvoiceReturnService(req.body);
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.salesInvoiceReturnDeletedSuccessfully,
      data,
    });
  },
);
