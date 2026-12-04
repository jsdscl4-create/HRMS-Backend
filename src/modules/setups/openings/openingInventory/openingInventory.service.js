import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { OpeningInventoryRepository } from "./openingInventory.repository.js";

const openingInventoryRepository = new OpeningInventoryRepository();

const loadRecord = async (openingInventoryId) => {
  const record = await openingInventoryRepository.findById(openingInventoryId);
  if (!record) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.openingInventoryNotFound);
  }
  return record;
};

export const createOpeningInventoryService = async (data, userId) => {
  const existing = await openingInventoryRepository.findActiveByDateRange(
    data.DateStart,
    data.DateEnd,
  );

  if (existing) {
    await openingInventoryRepository.appendInventory({
      _id: existing._id,
      InvoetoryData: data.InvoetoryData,
      userId,
    });
    const record = await openingInventoryRepository.findDetailedById(
      existing._id,
    );
    return { record, created: false };
  }

  const created = await openingInventoryRepository.create({ ...data, userId });
  const record = await openingInventoryRepository.findDetailedById(created._id);
  return { record, created: true };
};

export const updateOpeningInventoryService = async (data, userId) => {
  const { openingInventoryId } = data;
  await loadRecord(openingInventoryId);
  await openingInventoryRepository.updateById({
    ...data,
    _id: openingInventoryId,
    userId,
  });
  return await openingInventoryRepository.findDetailedById(openingInventoryId);
};

export const deleteOpeningInventoryService = async (data, userId) => {
  const { openingInventoryId } = data;
  await loadRecord(openingInventoryId);
  await openingInventoryRepository.deleteById({
    _id: openingInventoryId,
    userId,
  });
  return await openingInventoryRepository.findDetailedById(openingInventoryId);
};

export const deleteOpeningInventoryYearService = async (data, userId) => {
  const existing = await openingInventoryRepository.findActiveByDateRange(
    data.DateStart,
    data.DateEnd,
  );
  if (!existing) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.openingInventoryNotFound);
  }
  await openingInventoryRepository.deleteById({ _id: existing._id, userId });
  return await openingInventoryRepository.findDetailedById(existing._id);
};

export const updateOpeningInventoryStatusService = async (data, userId) => {
  const { openingInventoryId, Status } = data;
  await loadRecord(openingInventoryId);
  await openingInventoryRepository.updateStatus({
    _id: openingInventoryId,
    Status,
    userId,
  });
  return await openingInventoryRepository.findDetailedById(openingInventoryId);
};

export const openingInventoryListService = async () => {
  return await openingInventoryRepository.findAllSummary();
};

export const openingInventoryDetailService = async (openingInventoryId) => {
  const record =
    await openingInventoryRepository.findDetailedById(openingInventoryId);
  if (!record) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.openingInventoryNotFound);
  }
  return record;
};

export const openingInventoryYearsService = async () => {
  return await openingInventoryRepository.findYears();
};
