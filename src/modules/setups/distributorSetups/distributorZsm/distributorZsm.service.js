import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { addCodes, getNextCode } from "../../../../utils/nextCode.js";
import { withHashedPassword } from "../../../../utils/password.js";
import { DistributorZsmRepository } from "./distributorZsm.repository.js";

const distributorZsmRepository = new DistributorZsmRepository();

const PASSWORD_FIELD = "ZsmPassword";

export const createDistributorZsmService = async (data, userId) => {
  // model se aakhri code uthao, us se agla banao (01, 02 ...)
  const lastCode = await distributorZsmRepository.findLastCode();
  const code = getNextCode(lastCode);
  const doc = await withHashedPassword({ ...data, code }, PASSWORD_FIELD);
  return await distributorZsmRepository.create(doc, userId);
};

export const bulkCreateDistributorZsmService = async (data, userId) => {
  const ids = data.entries.map((e) => e.ZsmID).filter(Boolean);
  if (ids.length) {
    const existing = await distributorZsmRepository.findByIds(ids);
    if (existing.length)
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        `${labels.alreadyExists}: ${existing.map((e) => e.ZsmID).join(", ")}`,
      );
  }
  const lastCode = await distributorZsmRepository.findLastCode();
  const docs = await Promise.all(
    addCodes(data.entries, lastCode).map((d) =>
      withHashedPassword(d, PASSWORD_FIELD),
    ),
  );
  return await distributorZsmRepository.createMany(docs, userId);
};

export const updateDistributorZsmService = async (data, userId) => {
  const { distributorZsmId, ...rest } = data;
  const record = await distributorZsmRepository.findById(distributorZsmId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.distributorZsmNotFound);
  const fields = await withHashedPassword(rest, PASSWORD_FIELD);
  return await distributorZsmRepository.updateById(
    distributorZsmId,
    fields,
    userId,
  );
};

export const deleteDistributorZsmService = async (data, userId) => {
  const { distributorZsmId } = data;
  const record = await distributorZsmRepository.findById(distributorZsmId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.distributorZsmNotFound);
  return await distributorZsmRepository.deleteById(distributorZsmId, userId);
};

export const distributorZsmListService = async () => {
  return await distributorZsmRepository.findAll();
};
