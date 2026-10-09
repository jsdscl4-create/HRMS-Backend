import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { addCodes, getNextCode } from "../../../../utils/nextCode.js";
import { GroupRepository } from "./group.repository.js";

const groupRepository = new GroupRepository();

export const createGroupService = async (data, userId) => {
  // model se aakhri code uthao, us se agla banao (01, 02 ...)
  const lastCode = await groupRepository.findLastCode();
  const code = getNextCode(lastCode);
  return await groupRepository.create({ ...data, code }, userId);
};

export const bulkCreateGroupService = async (data, userId) => {
  const names = data.entries.map((e) => e.GroupName);
  const existing = await groupRepository.findByNames(names);
  if (existing.length)
    throw new AppError(
      HTTP_STATUS.CONFLICT,
      `${labels.alreadyExists}: ${existing.map((e) => e.GroupName).join(", ")}`,
    );
  const lastCode = await groupRepository.findLastCode();
  const docs = addCodes(data.entries, lastCode);
  return await groupRepository.createMany(docs, userId);
};

export const updateGroupService = async (data, userId) => {
  const { groupId, ...fields } = data;
  const record = await groupRepository.findById(groupId);
  if (!record) throw new AppError(HTTP_STATUS.NOT_FOUND, labels.groupNotFound);
  return await groupRepository.updateById(groupId, fields, userId);
};

export const deleteGroupService = async (data, userId) => {
  const { groupId } = data;
  const record = await groupRepository.findById(groupId);
  if (!record) throw new AppError(HTTP_STATUS.NOT_FOUND, labels.groupNotFound);
  return await groupRepository.deleteById(groupId, userId);
};

export const groupListService = async () => {
  return await groupRepository.findAll();
};
