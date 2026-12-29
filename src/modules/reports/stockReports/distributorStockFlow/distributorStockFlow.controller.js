import { AppError } from "../../../../errors/AppError.js";
import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import { distributorStockFlowReportService } from "./distributorStockFlow.service.js";

const toFilters = (body = {}) => {
  const stores = Array.isArray(body.stores)
    ? body.stores.map(String).filter(Boolean)
    : body.store
      ? [String(body.store)]
      : String(body.Store || "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
  const location = String(body.location || body.locationId || "").trim();

  return {
    startDate: body.startDate || body.dateFrom,
    endDate: body.endDate || body.dateTo,
    storeIds: [...new Set(stores)],
    locationId: location,
    damage: body.damage || "Fresh",
  };
};

export const distributorStockFlowReportController = catchAsync(
  async (req, res) => {
    const body = { ...(req.filters || {}), ...(req.body || {}) };
    const filters = toFilters(body);
    if (!filters.locationId) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        labels.locationRequired || "Location is required",
      );
    }
    if (!filters.storeIds.length) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        labels.departmentRequired || "Store is required",
      );
    }
    // Report leaf permission already gates this API — do not narrow by user.Store.
    const data = await distributorStockFlowReportService(filters);

    const storeNames = [
      ...new Set(
        (data.rows || []).map((row) => row.storeName).filter(Boolean),
      ),
    ];

    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      status: true,
      message:
        labels.distributorStockFlowFetchedSuccessfully ||
        "Distributor stock flow report fetched successfully",
      data: {
        ...data,
        rows: data.rows,
        meta: {
          ...(data.meta || {}),
          dateFrom: filters.startDate,
          dateTo: filters.endDate,
          qtyType: body.qtyType || "box",
          locationId: filters.locationId || body.location || "",
          storeIds: filters.storeIds,
          storeName: storeNames.length ? storeNames.join(", ") : "All",
          storeNames,
          status: body.status || "Post",
          damage: filters.damage || "Fresh",
          reportTitle: labels.distributorStockFlowReport || "Distributor Stock Flow Report",
          generatedAt: new Date().toISOString(),
        },
      },
    });
  },
);
