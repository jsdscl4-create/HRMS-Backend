import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import { storeLedgerReportService } from "./storeLedger.service.js";

/** FE POST body → store-ledger filters. */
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
    storeIds: [...new Set(stores)],
  };
};

export const storeLedgerReportController = catchAsync(async (req, res) => {
  const body = req.body || {};
  const filters = toFilters(body);
  let data;
  try {
    data = await storeLedgerReportService(filters);
  } catch (err) {
    console.error(
      "[StoreLedger]",
      filters,
      err?.name,
      err?.message,
      err?.path,
      err?.kind,
      err?.value,
    );
    throw err;
  }

  const storeNames = filters.storeIds.length
    ? data.meta?.storeNames || [
        ...new Set(
          (data.rows || []).map((row) => row.storeName).filter(Boolean),
        ),
      ]
    : [];

  res.set("X-Store-Ledger-Ms", String(data.meta?.ms ?? ""));
  res.set("X-Store-Ledger-Count", String((data.rows || []).length));

  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.storeLedgerReportFetchedSuccessfully,
    data: {
      ...data,
      meta: {
        ...(data.meta || {}),
        dateFrom: filters.startDate,
        dateTo: filters.endDate,
        storeIds: filters.storeIds,
        storeName: filters.storeIds.length ? storeNames.join(", ") : "All",
        storeNames,
        reportTitle: labels.storeLedgerReport,
        generatedAt: new Date().toISOString(),
      },
      totals: data.totals || {},
    },
  });
});
