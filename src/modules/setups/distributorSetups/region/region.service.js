import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { addCodes, getNextCode } from "../../../../utils/nextCode.js";
import { RegionRepository } from "./region.repository.js";

const regionRepository = new RegionRepository();

export const createRegionService = async (data, userId) => {
  // model se aakhri code uthao, us se agla banao (01, 02 ...)
  const lastCode = await regionRepository.findLastCode();
  const code = getNextCode(lastCode);
  return await regionRepository.create({ ...data, code }, userId);
};

export const bulkCreateRegionService = async (data, userId) => {
  const names = data.entries.map((e) => e.RegionName);
  const existing = await regionRepository.findByNames(names);
  if (existing.length)
    throw new AppError(
      HTTP_STATUS.CONFLICT,
      `${labels.alreadyExists}: ${existing.map((e) => e.RegionName).join(", ")}`,
    );
  const lastCode = await regionRepository.findLastCode();
  const docs = addCodes(data.entries, lastCode);
  return await regionRepository.createMany(docs, userId);
};

export const updateRegionService = async (data, userId) => {
  const { regionId, ...fields } = data;
  const record = await regionRepository.findById(regionId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.regionNotFound);
  return await regionRepository.updateById(regionId, fields, userId);
};

export const deleteRegionService = async (data, userId) => {
  const { regionId } = data;
  const record = await regionRepository.findById(regionId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.regionNotFound);
  return await regionRepository.deleteById(regionId, userId);
};

export const regionListService = async () => {
  return await regionRepository.findAll();
};
