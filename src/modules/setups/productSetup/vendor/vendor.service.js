import mongoose from "mongoose";
import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { getNextVendorCode } from "../../../../utils/vendorCode.js";
import { VendorRepository } from "./vendor.repository.js";

const vendorRepository = new VendorRepository();

const UNIQUE_FIELDS = ["VendorName", "ShortCode", "salesFlowRef"];

export const createVendorService = async (data, userId) => {
  const lastCode = await vendorRepository.findLastCode();
  const code = getNextVendorCode(lastCode);
  const newVendor = await vendorRepository.create({
    ...data,
    code,
    userId,
  });
  return newVendor;
};

// sab vendors ek saath save honge, koi ek bhi fail hua to koi save nahi hoga
export const bulkCreateVendorService = async (data, userId) => {
  const { vendors } = data;

  // pehle hi bata do kaunsi values DB me pehle se hain, taake user ek baar me sab theek kar le
  const values = Object.fromEntries(
    UNIQUE_FIELDS.map((f) => [
      f,
      vendors.map((v) => v[f]).filter((x) => x !== undefined),
    ]),
  );
  const existing = await vendorRepository.findExisting(values);
  if (existing.length) {
    const taken = UNIQUE_FIELDS.flatMap((f) => {
      const inDb = new Set(existing.map((e) => e[f]).filter(Boolean));
      return values[f].filter((x) => inDb.has(x)).map((x) => `${f} "${x}"`);
    });
    throw new AppError(
      HTTP_STATUS.CONFLICT,
      `${labels.vendorAlreadyExists}: ${taken.join(", ")}`,
    );
  }

  const session = await mongoose.startSession();
  try {
    let created;
    await session.withTransaction(async () => {
      let lastCode = await vendorRepository.findLastCode(session);
      const docs = vendors.map((v) => {
        lastCode = getNextVendorCode(lastCode);
        return { ...v, code: lastCode, createdBy: userId };
      });
      created = await vendorRepository.insertMany(docs, session);
    });
    return created;
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000)
      throw new AppError(HTTP_STATUS.CONFLICT, labels.vendorAlreadyExists);
    throw error;
  } finally {
    session.endSession();
  }
};

export const updateVendorService = async (data, userId) => {
  const { vendorId, ...fields } = data;
  const record = await vendorRepository.findById(vendorId);
  if (!record) throw new AppError(HTTP_STATUS.NOT_FOUND, labels.vendorNotFound);
  const updatedVendor = await vendorRepository.updateById({
    ...fields,
    _id: vendorId,
    userId,
  });
  return updatedVendor;
};

export const deleteVendorService = async (data, userId) => {
  const { vendorId } = data;
  const record = await vendorRepository.findById(vendorId);
  if (!record) throw new AppError(HTTP_STATUS.NOT_FOUND, labels.vendorNotFound);
  const deletedVendor = await vendorRepository.deleteById({
    _id: vendorId,
    userId,
  });
  return deletedVendor;
};

export const vendorListService = async () => {
  const records = await vendorRepository.findAll();
  return records;
};
