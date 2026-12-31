import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import { stockFlowReportService } from "./stockFlow.service.js";

/** FE POST body → stock-flow filters. */
const toFilters = (body = {}) => {
  const stores = Array.isArray(body.stores)
    ? body.stores.map(String).filter(Boolean)
    : body.store
      ? [String(body.store)]
      : String(body.Store || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

  return {
    startDate: body.startDate || body.dateFrom,
    endDate: body.endDate || body.dateTo,
    locationId: body.location || "",
    storeIds: [...new Set(stores)],
    damage: body.damage || "Fresh",
  };
};

export const stockFlowReportController = catchAsync(async (req, res) => {
  const body = req.body || {};
  const filters = toFilters(body);
  const data = await stockFlowReportService(filters);
  const storeNames = [
    ...new Set((data.rows || []).map((row) => row.storeName).filter(Boolean)),
  ];

  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.stockFlowReportFetchedSuccessfully,
    data: {
      ...data,
      meta: {
        ...(data.meta || {}),
        dateFrom: filters.startDate,
        dateTo: filters.endDate,
        qtyType: body.qtyType || "box",
        locationId: body.location || "",
        storeIds: filters.storeIds,
        storeName: storeNames.join(", "),
        storeNames,
        reportTitle: labels.stockFlowReport,
        generatedAt: new Date().toISOString(),
      },
      totals: data.totals || {},
    },
  });
});
