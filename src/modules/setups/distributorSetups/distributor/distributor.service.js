import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { addCodes, getNextCode } from "../../../../utils/nextCode.js";
import { withHashedPassword } from "../../../../utils/password.js";
import { DistributorRepository } from "./distributor.repository.js";

const distributorRepository = new DistributorRepository();

const PASSWORD_FIELD = "Password";

// addCodes `code` field lagata hai; distributor me woh DistrbutorSystemCode hai
const withSystemCode = ({ code, ...rest }) => ({
  ...rest,
  DistrbutorSystemCode: code,
});

export const createDistributorService = async (data, userId) => {
  // model se aakhri code uthao, us se agla banao (01, 02 ...)
  const lastCode = await distributorRepository.findLastCode();
  const DistrbutorSystemCode = getNextCode(lastCode);
  const doc = await withHashedPassword(
    { ...data, DistrbutorSystemCode },
    PASSWORD_FIELD,
  );
  return await distributorRepository.create(doc, userId);
};

export const bulkCreateDistributorService = async (data, userId) => {
  const names = data.entries.map((e) => e.DistrbutorName);
  const existing = await distributorRepository.findByNames(names);
  if (existing.length)
    throw new AppError(
      HTTP_STATUS.CONFLICT,
      `${labels.alreadyExists}: ${existing.map((e) => e.DistrbutorName).join(", ")}`,
    );
  const lastCode = await distributorRepository.findLastCode();
  const docs = await Promise.all(
    addCodes(data.entries, lastCode)
      .map(withSystemCode)
      .map((d) => withHashedPassword(d, PASSWORD_FIELD)),
  );
  return await distributorRepository.createMany(docs, userId);
};

export const updateDistributorService = async (data, userId) => {
  const { distributorId, ...rest } = data;
  const record = await distributorRepository.findById(distributorId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.distributorNotFound);
  const fields = await withHashedPassword(rest, PASSWORD_FIELD);
  return await distributorRepository.updateById(distributorId, fields, userId);
};

export const deleteDistributorService = async (data, userId) => {
  const { distributorId } = data;
  const record = await distributorRepository.findById(distributorId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.distributorNotFound);
  return await distributorRepository.deleteById(distributorId, userId);
};

export const distributorListService = async () => {
  return await distributorRepository.findAll();
};

export const distributorOptionsService = async (params = {}) => {
  return await distributorRepository.findOptions(params);
};
