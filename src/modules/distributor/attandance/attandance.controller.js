import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { catchAsync } from "../../../utils/catchAsync.js";
import { sendResponse } from "../../../utils/sendResponse.js";
import {
  createAttandanceService,
  getAllAttandanceService,
  getPendingExtractAttandanceService,
  getTodayAttandanceService,
  sortAttandanceService,
  updateAttandanceService,
} from "./attandance.service.js";

/** Mobile create — returns document body (JS-ERP compatible). */
export const createAttandanceController = catchAsync(async (req, res) => {
  const data = await createAttandanceService(req);
  sendResponse(res, HTTP_STATUS.OK, data);
});

export const getAllAttandanceController = catchAsync(async (_req, res) => {
  const data = await getAllAttandanceService();
  sendResponse(res, HTTP_STATUS.OK, { status: true, data });
});

export const getTodayAttandanceController = catchAsync(async (req, res) => {
  const payload = await getTodayAttandanceService(req.query);
  sendResponse(res, HTTP_STATUS.OK, payload);
});

export const getPendingExtractAttandanceController = catchAsync(
  async (_req, res) => {
    const data = await getPendingExtractAttandanceService();
    sendResponse(res, HTTP_STATUS.OK, { status: true, data });
  },
);

export const sortAttandanceController = catchAsync(async (req, res) => {
  const data = await sortAttandanceService(req.query);
  sendResponse(res, HTTP_STATUS.OK, { status: true, data });
});

/** Keep path typo `udpdata`; map extracted → Exrtact in service. */
export const updateAttandanceController = catchAsync(async (req, res) => {
  const data = await updateAttandanceService(req.params.id, req.body);
  sendResponse(res, HTTP_STATUS.OK, data);
});
