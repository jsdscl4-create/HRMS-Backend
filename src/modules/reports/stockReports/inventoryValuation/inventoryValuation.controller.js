import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import { inventoryValuationService } from "./inventoryValuation.service.js";

export const inventoryValuationController = catchAsync(async (req, res) => {
  const body = req.body || {};
  const data = await inventoryValuationService(body);

  res.set("X-Inv-Val-Ms", String(data.meta?.ms ?? ""));
  res.set("X-Inv-Val-Count", String((data.rows || []).length));

  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.inventoryValuationFetchedSuccessfully,
    data: {
      ...data,
      meta: {
        ...(data.meta || {}),
        reportTitle: labels.inventoryValuation,
        generatedAt: new Date().toISOString(),
      },
    },
  });
});
