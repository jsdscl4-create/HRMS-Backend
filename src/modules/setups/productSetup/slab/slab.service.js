import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { idOf } from "../../../../utils/objectId.js";
import { SlabRepository } from "./slab.repository.js";

const slabRepository = new SlabRepository();

// ek price list ka sirf ek slab ho sakta hai
const ensurePriceListFree = async (priceList) => {
  const existing = await slabRepository.findByPriceList(priceList);
  if (existing)
    throw new AppError(HTTP_STATUS.CONFLICT, labels.slabAlreadyExists);
};

export const createSlabService = async (data, userId) => {
  await ensurePriceListFree(data.priceList);
  return await slabRepository.create({ ...data, userId });
};

export const updateSlabService = async (data, userId) => {
  const { slabId, ...fields } = data;
  const record = await slabRepository.findById(slabId);
  if (!record) throw new AppError(HTTP_STATUS.NOT_FOUND, labels.slabNotFound);

  // validation ko sirf wohi fields milti hain jo bheji gayi, is liye record ke saath mila kar check karo
  const fromAmount = fields.fromAmount ?? record.fromAmount;
  const toAmount = fields.toAmount ?? record.toAmount;
  if (toAmount <= fromAmount)
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.slabAmountRangeInvalid);

  // price list badli to naye price list ka slab pehle se na ho
  const currentPriceList = idOf(record.priceList);
  if (fields.priceList && String(fields.priceList) !== currentPriceList)
    await ensurePriceListFree(fields.priceList);

  return await slabRepository.updateById({ ...fields, _id: slabId, userId });
};

export const deleteSlabService = async (data, userId) => {
  const { slabId } = data;
  const record = await slabRepository.findById(slabId);
  if (!record) throw new AppError(HTTP_STATUS.NOT_FOUND, labels.slabNotFound);
  return await slabRepository.deleteById({ _id: slabId, userId });
};

export const slabListService = async () => {
  return await slabRepository.findAll();
};
