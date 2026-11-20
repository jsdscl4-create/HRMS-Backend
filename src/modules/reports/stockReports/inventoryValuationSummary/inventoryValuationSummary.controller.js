import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import {
  inventoryValuationSummaryService,
  inventoryValuationUpdateRatesService,
} from "./inventoryValuationSummary.service.js";

export const inventoryValuationSummaryController = catchAsync(
  async (req, res) => {
    const body = req.body || {};
    const filters = {
      asOfDate: body.asOfDate || body.endDate || body.dateTo,
      storeId: String(body.storeId || body.store || body.Store || "").trim(),
      status: body.status || "Post",
      damage: body.damage || "Fresh",
    };

    const data = await inventoryValuationSummaryService(filters);

    res.set("X-Inv-Val-Ms", String(data.meta?.ms ?? ""));
    res.set("X-Inv-Val-Count", String((data.rows || []).length));

    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.inventoryValuationSummaryFetchedSuccessfully,
      data: {
        ...data,
        meta: {
          ...(data.meta || {}),
          reportTitle: labels.inventoryValuationSummary,
          generatedAt: new Date().toISOString(),
        },
      },
    });
  },
);

export const inventoryValuationUpdateRatesController = catchAsync(
  async (req, res) => {
    const body = req.body || {};
    const result = await inventoryValuationUpdateRatesService({
      storeId: String(body.storeId || body.store || "").trim(),
      items: body.items || [],
    });

    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: labels.inventoryValuationRatesUpdated,
      data: result,
    });
  },
);
