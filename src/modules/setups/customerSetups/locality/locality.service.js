import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { addCodes, getNextCode } from "../../../../utils/nextCode.js";
import { LocalityRepository } from "./locality.repository.js";

const localityRepository = new LocalityRepository();

export const createLocalityService = async (data, userId) => {
  // model se aakhri code uthao, us se agla banao (01, 02 ...)
  const lastCode = await localityRepository.findLastCode();
  const code = getNextCode(lastCode);
  return await localityRepository.create({ ...data, code }, userId);
};

export const bulkCreateLocalityService = async (data, userId) => {
  const names = data.entries.map((e) => e.LocalityName);
  const existing = await localityRepository.findByNames(names);
  if (existing.length)
    throw new AppError(
      HTTP_STATUS.CONFLICT,
      `${labels.alreadyExists}: ${existing.map((e) => e.LocalityName).join(", ")}`,
    );
  const lastCode = await localityRepository.findLastCode();
  const docs = addCodes(data.entries, lastCode);
  return await localityRepository.createMany(docs, userId);
};

export const updateLocalityService = async (data, userId) => {
  const { localityId, ...fields } = data;
  const record = await localityRepository.findById(localityId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.localityNotFound);
  return await localityRepository.updateById(localityId, fields, userId);
};

export const deleteLocalityService = async (data, userId) => {
  const { localityId } = data;
  const record = await localityRepository.findById(localityId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.localityNotFound);
  return await localityRepository.deleteById(localityId, userId);
};

export const localityListService = async () => {
  return await localityRepository.findAll();
};
