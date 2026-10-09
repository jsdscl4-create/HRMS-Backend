import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { addCodes, getNextCode } from "../../../../utils/nextCode.js";
import { TerritoryRepository } from "./territory.repository.js";

const territoryRepository = new TerritoryRepository();

export const createTerritoryService = async (data, userId) => {
  // model se aakhri code uthao, us se agla banao (01, 02 ...)
  const lastCode = await territoryRepository.findLastCode();
  const code = getNextCode(lastCode);
  return await territoryRepository.create({ ...data, code }, userId);
};

export const bulkCreateTerritoryService = async (data, userId) => {
  const names = data.entries.map((e) => e.TerrotoryName);
  const existing = await territoryRepository.findByNames(names);
  if (existing.length)
    throw new AppError(
      HTTP_STATUS.CONFLICT,
      `${labels.alreadyExists}: ${existing.map((e) => e.TerrotoryName).join(", ")}`,
    );
  const lastCode = await territoryRepository.findLastCode();
  const docs = addCodes(data.entries, lastCode);
  return await territoryRepository.createMany(docs, userId);
};

export const updateTerritoryService = async (data, userId) => {
  const { territoryId, ...fields } = data;
  const record = await territoryRepository.findById(territoryId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.territoryNotFound);
  return await territoryRepository.updateById(territoryId, fields, userId);
};

export const deleteTerritoryService = async (data, userId) => {
  const { territoryId } = data;
  const record = await territoryRepository.findById(territoryId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.territoryNotFound);
  return await territoryRepository.deleteById(territoryId, userId);
};

export const territoryListService = async () => {
  return await territoryRepository.findAll();
};
