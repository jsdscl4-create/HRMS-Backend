import mongoose from "mongoose";
import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { writeActivityLog } from "../../../../utils/activityLog.js";
import { OpeningInventory } from "../openingInventory/openingInventory.model.js";
import {
  activeStatusFilter,
  formatFinancialYear,
  getActiveFinancialYear,
  notDeleted,
  validateFinancialYear,
} from "./financialYear.active.js";

export const financialYearActiveService = async () => getActiveFinancialYear();

export const financialYearListService = async () => {
  const years = await OpeningInventory.find(notDeleted)
    .select("_id DateStart DateEnd Status")
    .sort({ DateStart: -1 })
    .lean();
  return years.map(formatFinancialYear);
};

export const financialYearSetActiveService = async (id, userId) => {
  if (!id || !mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.financialYearIdRequired);
  }

  const target = await OpeningInventory.findOne({
    _id: id,
    ...notDeleted,
  }).select("_id DateStart DateEnd Status");

  if (!target) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.financialYearNotFound);
  }

  await OpeningInventory.updateMany(
    {
      ...activeStatusFilter,
      ...notDeleted,
    },
    { $set: { Status: "Closed" } },
  );

  target.Status = "Open";
  if (userId) target.createdBy = userId;
  await target.save();

  const data = formatFinancialYear(target.toObject());

  await writeActivityLog({
    userId,
    action: "update",
    page: "Financial Year",
    refNumber: `${data.startDate}_${data.endDate}`,
    responseStatus: 200,
    payload: {
      openingInventoryId: data._id,
      startDate: data.startDate,
      endDate: data.endDate,
      status: data.status,
    },
  });

  return data;
};

export const financialYearValidateService = async (date) =>
  validateFinancialYear(date);
