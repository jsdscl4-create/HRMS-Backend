import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { AppError } from "../../../errors/AppError.js";
import {
  resolveAttendanceImageUrl,
  resolveOrderBookerName,
} from "./attandance.image.js";
import { attandanceRepository } from "./attandance.repository.js";

const text = (value) => (value == null ? "" : String(value).trim());

export const createAttandanceService = async (req) => {
  const body = { ...(req.body || {}) };
  const date = text(body.date);
  const markingType = text(body.markingType);
  const UserId = text(body.UserId);

  const existing = await attandanceRepository.findOneByUniqueKey(
    date,
    markingType,
    UserId,
  );
  if (existing) {
    throw new AppError(
      HTTP_STATUS.UNAUTHORIZED,
      `You Allready ${markingType}`,
    );
  }

  const bookerName = await resolveOrderBookerName(UserId, body.bookername);
  const imageUrl = await resolveAttendanceImageUrl(req, bookerName);
  if (!imageUrl) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, "Image is required");
  }

  return attandanceRepository.create({
    ...body,
    UserId,
    date,
    markingType,
    image: req.file?.originalname || text(body.image),
    uri: imageUrl,
    imageUrl,
  });
};

export const getAllAttandanceService = async () =>
  attandanceRepository.findAll();

export const getTodayAttandanceService = async (query = {}) => {
  const UserId = text(query.UserId || query.userId);
  const date = text(query.date);
  if (!UserId || !date) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      "UserId and date are required",
    );
  }

  const rows = await attandanceRepository.findByUserAndDate(UserId, date);
  const checkedIn = rows.some(
    (row) => String(row.markingType || "").toLowerCase() === "check-in",
  );
  const checkedOut = rows.some(
    (row) => String(row.markingType || "").toLowerCase() === "check-out",
  );

  return {
    status: true,
    data: rows,
    checkedIn,
    checkedOut,
    date,
    UserId,
  };
};

export const getPendingExtractAttandanceService = async () =>
  attandanceRepository.findPendingExtract();

export const sortAttandanceService = async (query = {}) => {
  const startDate = text(query.startDate);
  const endDate = text(query.endDate);
  if (!startDate || !endDate) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      "startDate and endDate are required",
    );
  }
  return attandanceRepository.findSortedWithLocation(startDate, endDate);
};

export const updateAttandanceService = async (id, body = {}) => {
  const payload = { ...body };
  if (payload.extracted != null && payload.Exrtact == null) {
    payload.Exrtact = payload.extracted;
  }
  return attandanceRepository.updateById(id, payload);
};
