import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { addCodes, getNextCode } from "../../../../utils/nextCode.js";
import { SubChannelRepository } from "./subChannel.repository.js";

const subChannelRepository = new SubChannelRepository();

export const createSubChannelService = async (data, userId) => {
  // model se aakhri code uthao, us se agla banao (01, 02 ...)
  const lastCode = await subChannelRepository.findLastCode();
  const code = getNextCode(lastCode);
  return await subChannelRepository.create({ ...data, code }, userId);
};

export const bulkCreateSubChannelService = async (data, userId) => {
  const names = data.entries.map((e) => e.SubChanneName);
  const existing = await subChannelRepository.findByNames(names);
  if (existing.length)
    throw new AppError(
      HTTP_STATUS.CONFLICT,
      `${labels.alreadyExists}: ${existing.map((e) => e.SubChanneName).join(", ")}`,
    );
  const lastCode = await subChannelRepository.findLastCode();
  const docs = addCodes(data.entries, lastCode);
  return await subChannelRepository.createMany(docs, userId);
};

export const updateSubChannelService = async (data, userId) => {
  const { subChannelId, ...fields } = data;
  const record = await subChannelRepository.findById(subChannelId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.subChannelNotFound);
  return await subChannelRepository.updateById(subChannelId, fields, userId);
};

export const deleteSubChannelService = async (data, userId) => {
  const { subChannelId } = data;
  const record = await subChannelRepository.findById(subChannelId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.subChannelNotFound);
  return await subChannelRepository.deleteById(subChannelId, userId);
};

export const subChannelListService = async () => {
  return await subChannelRepository.findAll();
};
