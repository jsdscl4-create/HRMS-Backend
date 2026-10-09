import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { addCodes, getNextCode } from "../../../../utils/nextCode.js";
import { ZoneRepository } from "./zone.repository.js";

const zoneRepository = new ZoneRepository();

export const createZoneService = async (data, userId) => {
  // model se aakhri code uthao, us se agla banao (01, 02 ...)
  const lastCode = await zoneRepository.findLastCode();
  const code = getNextCode(lastCode);
  return await zoneRepository.create({ ...data, code }, userId);
};

export const bulkCreateZoneService = async (data, userId) => {
  const names = data.entries.map((e) => e.ZoneName);
  const existing = await zoneRepository.findByNames(names);
  if (existing.length)
    throw new AppError(
      HTTP_STATUS.CONFLICT,
      `${labels.alreadyExists}: ${existing.map((e) => e.ZoneName).join(", ")}`,
    );
  const lastCode = await zoneRepository.findLastCode();
  const docs = addCodes(data.entries, lastCode);
  return await zoneRepository.createMany(docs, userId);
};

export const updateZoneService = async (data, userId) => {
  const { zoneId, ...fields } = data;
  const record = await zoneRepository.findById(zoneId);
  if (!record) throw new AppError(HTTP_STATUS.NOT_FOUND, labels.zoneNotFound);
  return await zoneRepository.updateById(zoneId, fields, userId);
};

export const deleteZoneService = async (data, userId) => {
  const { zoneId } = data;
  const record = await zoneRepository.findById(zoneId);
  if (!record) throw new AppError(HTTP_STATUS.NOT_FOUND, labels.zoneNotFound);
  return await zoneRepository.deleteById(zoneId, userId);
};

export const zoneListService = async () => {
  return await zoneRepository.findAll();
};
