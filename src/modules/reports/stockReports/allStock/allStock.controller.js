import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { labels } from "../../../../labels/index.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { sendResponse } from "../../../../utils/sendResponse.js";
import { allStockReportService } from "./allStock.service.js";

/** Stock Reports → All Stock (legacy AllStock.jsx carton/boxes math). */
export const allStockReportController = catchAsync(async (req, res) => {
  const stores = req.query?.stores || req.params?.Store || "";
  const data = await allStockReportService({ stores });
  sendResponse(res, HTTP_STATUS.OK, {
    success: true,
    message: labels.totalProductFetchedSuccessfully,
    data,
  });
});
