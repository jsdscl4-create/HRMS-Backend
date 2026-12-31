import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { labels } from "../../../labels/index.js";
import { catchAsync } from "../../../utils/catchAsync.js";
import { sendResponse } from "../../../utils/sendResponse.js";
import {
  createDistributorSaleInvoiceService,
  deleteDistributorSaleInvoiceService,
  distributorLedgerService,
  distributorPriceListService,
  distributorSaleInvoiceByDistributorsService,
  distributorSaleInvoiceDetailService,
  distributorSaleInvoiceListService,
} from "./saleInvoice.service.js";

export const createDistributorSaleInvoiceController = catchAsync(
  async (req, res) => {
    const data = await createDistributorSaleInvoiceService(
      req.body,
      req.user?.userId,
    );
    sendResponse(res, HTTP_STATUS.CREATED, {
      success: true,
      message: labels.distributorSaleInvoiceCreatedSuccessfully,
      data,
    });
  },
);


export const deleteDistributorSaleInvoiceController = catchAsync(
  async (req, res) => {
    const data = await deleteDistributorSaleInvoiceService(req.body);
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.distributorSaleInvoiceDeletedSuccessfully,
      data,
    });
  },
);

export const distributorSaleInvoiceListController = catchAsync(
  async (req, res) => {
    const result = await distributorSaleInvoiceListService(
      req.query || {},
      req.user,
    );
    if (Array.isArray(result)) {
      sendResponse(res, HTTP_STATUS.OK, {
        success: true,
        message: labels.distributorSaleInvoiceFetchedSuccessfully,
        data: result,
      });
      return;
    }
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.distributorSaleInvoiceFetchedSuccessfully,
      data: result.data,
      total: result.total,
      page: result.page,
      limit: result.limit,
    });
  },
);

export const distributorSaleInvoiceByDistributorsController = catchAsync(
  async (req, res) => {
    const data = await distributorSaleInvoiceByDistributorsService(
      req.body || {},
    );
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.distributorSaleInvoiceFetchedSuccessfully,
      data,
    });
  },
);

export const distributorSaleInvoiceDetailController = catchAsync(
  async (req, res) => {
    const data = await distributorSaleInvoiceDetailService(
      req.params.distributorSaleInvoiceId,
      req.user,
    );
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.distributorSaleInvoiceFetchedSuccessfully,
      data,
    });
  },
);

export const distributorLedgerController = catchAsync(async (req, res) => {
  const asOf = req.query?.asOf || req.query?.date || req.query?.InvoiceDate;
  const data = await distributorLedgerService(
    req.params.distributorId,
    asOf,
    req.user,
  );
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.distributorLedgerFetchedSuccessfully,
    data,
  });
});

export const distributorPriceListController = catchAsync(async (req, res) => {
  const data = await distributorPriceListService(
    req.params.distributorId,
    req.user,
  );
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.distributorPriceListFetchedSuccessfully,
    data,
  });
});
