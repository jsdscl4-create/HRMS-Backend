import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { addCodes, getNextCode } from "../../../../utils/nextCode.js";
import { withHashedPassword } from "../../../../utils/password.js";
import { DistributorOrderBookerRepository } from "./distributorOrderBooker.repository.js";

const distributorOrderBookerRepository = new DistributorOrderBookerRepository();

const PASSWORD_FIELD = "OrderBookerPassword";

export const createDistributorOrderBookerService = async (data, userId) => {
  // model se aakhri code uthao, us se agla banao (01, 02 ...)
  const lastCode = await distributorOrderBookerRepository.findLastCode();
  const code = getNextCode(lastCode);
  const doc = await withHashedPassword({ ...data, code }, PASSWORD_FIELD);
  return await distributorOrderBookerRepository.create(doc, userId);
};

export const bulkCreateDistributorOrderBookerService = async (data, userId) => {
  const ids = data.entries.map((e) => e.OrderBookerID).filter(Boolean);
  if (ids.length) {
    const existing = await distributorOrderBookerRepository.findByIds(ids);
    if (existing.length)
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        `${labels.alreadyExists}: ${existing.map((e) => e.OrderBookerID).join(", ")}`,
      );
  }
  const lastCode = await distributorOrderBookerRepository.findLastCode();
  const docs = await Promise.all(
    addCodes(data.entries, lastCode).map((d) =>
      withHashedPassword(d, PASSWORD_FIELD),
    ),
  );
  return await distributorOrderBookerRepository.createMany(docs, userId);
};

export const updateDistributorOrderBookerService = async (data, userId) => {
  const { distributorOrderBookerId, ...rest } = data;
  const record =
    await distributorOrderBookerRepository.findById(distributorOrderBookerId);
  if (!record)
    throw new AppError(
      HTTP_STATUS.NOT_FOUND,
      labels.distributorOrderBookerNotFound,
    );
  const fields = await withHashedPassword(rest, PASSWORD_FIELD);
  return await distributorOrderBookerRepository.updateById(
    distributorOrderBookerId,
    fields,
    userId,
  );
};

export const deleteDistributorOrderBookerService = async (data, userId) => {
  const { distributorOrderBookerId } = data;
  const record =
    await distributorOrderBookerRepository.findById(distributorOrderBookerId);
  if (!record)
    throw new AppError(
      HTTP_STATUS.NOT_FOUND,
      labels.distributorOrderBookerNotFound,
    );
  return await distributorOrderBookerRepository.deleteById(
    distributorOrderBookerId,
    userId,
  );
};

export const distributorOrderBookerListService = async () => {
  return await distributorOrderBookerRepository.findAll();
};
