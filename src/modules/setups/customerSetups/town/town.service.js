import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { addCodes, getNextCode } from "../../../../utils/nextCode.js";
import { TownRepository } from "./town.repository.js";

const townRepository = new TownRepository();

export const createTownService = async (data, userId) => {
  // model se aakhri code uthao, us se agla banao (01, 02 ...)
  const lastCode = await townRepository.findLastCode();
  const code = getNextCode(lastCode);
  return await townRepository.create({ ...data, code }, userId);
};

export const bulkCreateTownService = async (data, userId) => {
  const names = data.entries.map((e) => e.TownName);
  const existing = await townRepository.findByNames(names);
  if (existing.length)
    throw new AppError(
      HTTP_STATUS.CONFLICT,
      `${labels.alreadyExists}: ${existing.map((e) => e.TownName).join(", ")}`,
    );
  const lastCode = await townRepository.findLastCode();
  const docs = addCodes(data.entries, lastCode);
  return await townRepository.createMany(docs, userId);
};

export const updateTownService = async (data, userId) => {
  const { townId, ...fields } = data;
  const record = await townRepository.findById(townId);
  if (!record) throw new AppError(HTTP_STATUS.NOT_FOUND, labels.townNotFound);
  return await townRepository.updateById(townId, fields, userId);
};

export const deleteTownService = async (data, userId) => {
  const { townId } = data;
  const record = await townRepository.findById(townId);
  if (!record) throw new AppError(HTTP_STATUS.NOT_FOUND, labels.townNotFound);
  return await townRepository.deleteById(townId, userId);
};

export const townListService = async () => {
  return await townRepository.findAll();
};
