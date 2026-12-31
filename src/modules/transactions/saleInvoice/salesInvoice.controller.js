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
  deleteSalesInvoiceService,
  postSalesInvoiceService,
  salesInvoiceByIdsService,
  salesInvoiceDetailService,
  salesInvoiceListService,
  salesInvoiceOptionsService,
  salesInvoiceRangeBoundsService,
  salesInvoiceRangeIdsService,
  salesInvoiceOpenByClientService,
  salesInvoiceOpenByClientsService,
  salesInvoiceRemainingByRefsService,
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
  const message =
    data.skippedCount > 0
      ? labels.salesInvoiceBulkPostedPartial
          .replace("{posted}", String(data.postedCount))
          .replace("{skipped}", String(data.skippedCount))
      : labels.salesInvoiceBulkPostedSuccessfully;
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message,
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
  const message =
    data.skippedCount > 0
      ? labels.salesInvoiceBulkUnpostedPartial
          .replace("{unposted}", String(data.unpostedCount))
          .replace("{skipped}", String(data.skippedCount))
      : labels.salesInvoiceBulkUnpostedSuccessfully;
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message,
    data,
  });
});

export const salesInvoiceListController = catchAsync(async (req, res) => {
  const result = await salesInvoiceListService(req.query || {});
  if (Array.isArray(result)) {
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.salesInvoiceFetchedSuccessfully,
      data: result,
    });
    return;
  }
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.salesInvoiceFetchedSuccessfully,
    data: result.data,
    total: result.total,
    page: result.page,
    limit: result.limit,
  });
});

export const salesInvoiceOptionsController = catchAsync(async (req, res) => {
  const data = await salesInvoiceOptionsService(req.query || {});
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.salesInvoiceFetchedSuccessfully,
    data,
  });
});

export const salesInvoiceRangeBoundsController = catchAsync(async (req, res) => {
  const data = await salesInvoiceRangeBoundsService(req.filters);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.salesInvoiceFetchedSuccessfully,
    data,
  });
});

export const salesInvoiceRangeIdsController = catchAsync(async (req, res) => {
  const data = await salesInvoiceRangeIdsService(req.filters);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.salesInvoiceFetchedSuccessfully,
    data,
  });
});

export const salesInvoiceByIdsController = catchAsync(async (req, res) => {
  const data = await salesInvoiceByIdsService(req.body?.salesInvoiceIds);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.salesInvoiceFetchedSuccessfully,
    data,
  });
});

export const salesInvoiceRemainingByRefsController = catchAsync(
  async (req, res) => {
    const data = await salesInvoiceRemainingByRefsService(req.body?.refs);
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.salesInvoiceFetchedSuccessfully,
      data,
    });
  },
);

export const salesInvoiceOpenByClientController = catchAsync(
  async (req, res) => {
    const data = await salesInvoiceOpenByClientService(req.query || {});
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.salesInvoiceFetchedSuccessfully,
      data,
    });
  },
);

export const salesInvoiceOpenByClientsController = catchAsync(
  async (req, res) => {
    const data = await salesInvoiceOpenByClientsService(req.body || {});
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.salesInvoiceFetchedSuccessfully,
      data,
    });
  },
);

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

export const deleteSalesInvoiceController = catchAsync(async (req, res) => {
  const data = await deleteSalesInvoiceService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.salesInvoiceDeletedSuccessfully,
    data,
  });
});
