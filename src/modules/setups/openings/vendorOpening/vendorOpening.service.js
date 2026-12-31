import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { idOf } from "../../../../utils/objectId.js";
import { VendorOpeningRepository } from "./vendorOpening.repository.js";

const vendorOpeningRepository = new VendorOpeningRepository();

const vendorIdOf = (value) =>
  idOf(value).replace(/^Vendor\s*:\s*/i, "").trim();

const storeIdOf = (line) => {
  const lower = idOf(line?.store);
  const upper = idOf(line?.Store);
  if (lower && lower !== "0") return lower;
  if (upper && upper !== "0") return upper;
  return "";
};

export const buildVendorLines = (rows = []) =>
  rows
    .map((item, index) => {
      const vendor = vendorIdOf(item?.Vendor);
      if (!vendor) return null;
      const store = storeIdOf(item);
      const line = {
        id: item?.id != null && item.id !== "" ? item.id : index + 1,
        Vendor: vendor,
        Debit: Number(item?.Debit || 0),
        Credit: Number(item?.Credit || 0),
      };
      if (store) line.Store = store;
      return line;
    })
    .filter(Boolean);

const loadRecord = async (vendorOpeningId) => {
  const record = await vendorOpeningRepository.findById(vendorOpeningId);
  if (!record) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.vendorOpeningNotFound);
  }
  return record;
};

export const createVendorOpeningService = async (data, userId) => {
  const created = await vendorOpeningRepository.create({
    ...data,
    VendorData: buildVendorLines(data.VendorData),
    userId,
  });
  return await vendorOpeningRepository.findDetailedById(created._id);
};

export const updateVendorOpeningService = async (data, userId) => {
  const { vendorOpeningId } = data;
  await loadRecord(vendorOpeningId);
  await vendorOpeningRepository.updateById({
    ...data,
    VendorData: buildVendorLines(data.VendorData),
    _id: vendorOpeningId,
    userId,
  });
  return await vendorOpeningRepository.findDetailedById(vendorOpeningId);
};

export const deleteVendorOpeningService = async (data, userId) => {
  const { vendorOpeningId } = data;
  await loadRecord(vendorOpeningId);
  await vendorOpeningRepository.deleteById({
    _id: vendorOpeningId,
    userId,
  });
  return await vendorOpeningRepository.findDetailedById(vendorOpeningId);
};

export const vendorOpeningListService = async () => {
  return await vendorOpeningRepository.findAll();
};

export const vendorOpeningDetailService = async (vendorOpeningId) => {
  const record =
    await vendorOpeningRepository.findDetailedById(vendorOpeningId);
  if (!record) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.vendorOpeningNotFound);
  }
  return record;
};
