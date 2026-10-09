import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { addCodes, getNextCode } from "../../../../utils/nextCode.js";
import { TransporterRepository } from "./transporter.repository.js";

const transporterRepository = new TransporterRepository();

export const createTransporterService = async (data, userId) => {
  // model se aakhri code uthao, us se agla banao (01, 02 ...)
  const lastCode = await transporterRepository.findLastCode();
  const code = getNextCode(lastCode);
  return await transporterRepository.create({ ...data, code }, userId);
};

export const bulkCreateTransporterService = async (data, userId) => {
  const names = data.entries.map((e) => e.TransporterName);
  const existing = await transporterRepository.findByNames(names);
  if (existing.length)
    throw new AppError(
      HTTP_STATUS.CONFLICT,
      `${labels.alreadyExists}: ${existing.map((e) => e.TransporterName).join(", ")}`,
    );
  const lastCode = await transporterRepository.findLastCode();
  const docs = addCodes(data.entries, lastCode);
  return await transporterRepository.createMany(docs, userId);
};

export const updateTransporterService = async (data, userId) => {
  const { transporterId, ...fields } = data;
  const record = await transporterRepository.findById(transporterId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.transporterNotFound);
  return await transporterRepository.updateById(transporterId, fields, userId);
};

export const deleteTransporterService = async (data, userId) => {
  const { transporterId } = data;
  const record = await transporterRepository.findById(transporterId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.transporterNotFound);
  return await transporterRepository.deleteById(transporterId, userId);
};

export const transporterListService = async () => {
  return await transporterRepository.findAll();
};
