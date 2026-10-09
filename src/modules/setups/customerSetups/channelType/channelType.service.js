import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { addCodes, getNextCode } from "../../../../utils/nextCode.js";
import { ChannelTypeRepository } from "./channelType.repository.js";

const channelTypeRepository = new ChannelTypeRepository();

export const createChannelTypeService = async (data, userId) => {
  // model se aakhri code uthao, us se agla banao (01, 02 ...)
  const lastCode = await channelTypeRepository.findLastCode();
  const code = getNextCode(lastCode);
  return await channelTypeRepository.create({ ...data, code }, userId);
};

export const bulkCreateChannelTypeService = async (data, userId) => {
  const names = data.entries.map((e) => e.ChanneTypeName);
  const existing = await channelTypeRepository.findByNames(names);
  if (existing.length)
    throw new AppError(
      HTTP_STATUS.CONFLICT,
      `${labels.alreadyExists}: ${existing.map((e) => e.ChanneTypeName).join(", ")}`,
    );
  const lastCode = await channelTypeRepository.findLastCode();
  const docs = addCodes(data.entries, lastCode);
  return await channelTypeRepository.createMany(docs, userId);
};

export const updateChannelTypeService = async (data, userId) => {
  const { channelTypeId, ...fields } = data;
  const record = await channelTypeRepository.findById(channelTypeId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.channelTypeNotFound);
  return await channelTypeRepository.updateById(channelTypeId, fields, userId);
};

export const deleteChannelTypeService = async (data, userId) => {
  const { channelTypeId } = data;
  const record = await channelTypeRepository.findById(channelTypeId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.channelTypeNotFound);
  return await channelTypeRepository.deleteById(channelTypeId, userId);
};

export const channelTypeListService = async () => {
  return await channelTypeRepository.findAll();
};
