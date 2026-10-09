import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { addCodes, getNextCode } from "../../../../utils/nextCode.js";
import { ChannelRepository } from "./channel.repository.js";

const channelRepository = new ChannelRepository();

export const createChannelService = async (data, userId) => {
  // model se aakhri code uthao, us se agla banao (01, 02 ...)
  const lastCode = await channelRepository.findLastCode();
  const code = getNextCode(lastCode);
  return await channelRepository.create({ ...data, code }, userId);
};

export const bulkCreateChannelService = async (data, userId) => {
  const names = data.entries.map((e) => e.ChanneName);
  const existing = await channelRepository.findByNames(names);
  if (existing.length)
    throw new AppError(
      HTTP_STATUS.CONFLICT,
      `${labels.alreadyExists}: ${existing.map((e) => e.ChanneName).join(", ")}`,
    );
  const lastCode = await channelRepository.findLastCode();
  const docs = addCodes(data.entries, lastCode);
  return await channelRepository.createMany(docs, userId);
};

export const updateChannelService = async (data, userId) => {
  const { channelId, ...fields } = data;
  const record = await channelRepository.findById(channelId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.channelNotFound);
  return await channelRepository.updateById(channelId, fields, userId);
};

export const deleteChannelService = async (data, userId) => {
  const { channelId } = data;
  const record = await channelRepository.findById(channelId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.channelNotFound);
  return await channelRepository.deleteById(channelId, userId);
};

export const channelListService = async () => {
  return await channelRepository.findAll();
};
