import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  imbalanceVouchersExportService,
  imbalanceVouchersLookupsService,
  imbalanceVouchersService,
} from "./imbalanceVouchers.service.js";

export const imbalanceVouchersLookupsController = catchAsync(
  async (_req, res) => {
    const data = await imbalanceVouchersLookupsService();
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message:
        labels.imbalanceVouchersLookupsFetchedSuccessfully ||
        "Imbalance vouchers lookups fetched successfully",
      data,
    });
  },
);

export const imbalanceVouchersQueryController = catchAsync(async (req, res) => {
  const data = await imbalanceVouchersService(req.body);
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message:
      labels.imbalanceVouchersFetchedSuccessfully ||
      "Imbalance vouchers report fetched successfully",
    data,
  });
});

export const imbalanceVouchersExportController = catchAsync(
  async (req, res) => {
    try {
      await imbalanceVouchersExportService(req.filters, res);
    } catch (error) {
      if (res.headersSent) {
        res.destroy(error);
        return;
      }
      throw error;
    }
  },
);
