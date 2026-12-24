import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { getNextCode } from "../../../../utils/nextCode.js";
import { applyPriceListSchemes } from "../../../../utils/schemeAmount.js";
import { PriceListRepository } from "./priceList.repository.js";

const priceListRepository = new PriceListRepository();

const withCalculatedSchemes = (data = {}) => ({
  ...data,
  PriceListData: applyPriceListSchemes(data.PriceListData),
});

export const createPriceListService = async (data, userId) => {
  const lastNumber = await priceListRepository.findLastNumber();
  return await priceListRepository.create(
    {
      ...withCalculatedSchemes(data),
      PriceListNumber: getNextCode(lastNumber),
    },
    userId,
  );
};

export const updatePriceListService = async (data, userId) => {
  const { priceListId, ...fields } = data;
  const record = await priceListRepository.findById(priceListId);
  if (!record) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.priceListNotFound);
  }
  return await priceListRepository.updateById(
    priceListId,
    withCalculatedSchemes(fields),
    userId,
  );
};

export const priceListListService = async () => {
  return await priceListRepository.findAll();
};

export const priceListOptionsService = async () => {
  return await priceListRepository.findOptions();
};

export const priceListByIdsService = async (ids) => {
  return await priceListRepository.findDetailedByIds(ids);
};
