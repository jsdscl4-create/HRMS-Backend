import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { addCodes, getNextCode } from "../../../../utils/nextCode.js";
import { CityRepository } from "./city.repository.js";

const cityRepository = new CityRepository();

export const createCityService = async (data, userId) => {
  // model se aakhri code uthao, us se agla banao (01, 02 ...)
  const lastCode = await cityRepository.findLastCode();
  const code = getNextCode(lastCode);
  return await cityRepository.create({ ...data, code }, userId);
};

export const bulkCreateCityService = async (data, userId) => {
  const names = data.entries.map((e) => e.CityName);
  const existing = await cityRepository.findByNames(names);
  if (existing.length)
    throw new AppError(
      HTTP_STATUS.CONFLICT,
      `${labels.alreadyExists}: ${existing.map((e) => e.CityName).join(", ")}`,
    );
  const lastCode = await cityRepository.findLastCode();
  const docs = addCodes(data.entries, lastCode);
  return await cityRepository.createMany(docs, userId);
};

export const updateCityService = async (data, userId) => {
  const { cityId, ...fields } = data;
  const record = await cityRepository.findById(cityId);
  if (!record) throw new AppError(HTTP_STATUS.NOT_FOUND, labels.cityNotFound);
  return await cityRepository.updateById(cityId, fields, userId);
};

export const deleteCityService = async (data, userId) => {
  const { cityId } = data;
  const record = await cityRepository.findById(cityId);
  if (!record) throw new AppError(HTTP_STATUS.NOT_FOUND, labels.cityNotFound);
  return await cityRepository.deleteById(cityId, userId);
};

export const cityListService = async () => {
  return await cityRepository.findAll();
};
