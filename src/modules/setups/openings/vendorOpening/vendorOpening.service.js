import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { VendorOpeningRepository } from "./vendorOpening.repository.js";

const vendorOpeningRepository = new VendorOpeningRepository();

const vendorIdOf = (value) =>
  String(value?._id || value || "")
    .replace(/^Vendor\s*:\s*/i, "")
    .trim();

const storeIdOf = (line) => {
  const lower = line?.store != null && line.store !== "" ? String(line.store?._id || line.store) : "";
  const upper = line?.Store != null && line.Store !== "" ? String(line.Store?._id || line.Store) : "";
  if (lower && lower !== "0") return lower;
  if (upper && upper !== "0") return upper;
  return lower || upper || "0";
};

export const buildVendorLines = (rows = []) =>
  rows
    .map((item) => {
      const vendor = vendorIdOf(item?.Vendor);
      const store = storeIdOf(item);
      const debit = Number(item?.Debit || 0);
      const credit = Number(item?.Credit || 0);
      if (!vendor) return null;
      if (debit === 0 && credit === 0) return null;
      return {
        id: `${vendor}||${store}`,
        Vendor: vendor,
        Store: store,
        store,
        Debit: debit,
        Credit: credit,
      };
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
