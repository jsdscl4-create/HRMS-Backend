import mongoose from "mongoose";
import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import {
  buildMasterCode,
  getNextCategoryCode,
} from "../../../../utils/categoryCode.js";
import { VendorRepository } from "../vendor/vendor.repository.js";
import { CategoryRepository } from "./category.repository.js";

const categoryRepository = new CategoryRepository();
const vendorRepository = new VendorRepository();

// vendor maujood (aur delete na hua) hona chahiye, warna master code nahi ban sakta
const getVendorOrFail = async (vendorId) => {
  const vendor = await vendorRepository.findById(vendorId);
  if (!vendor) throw new AppError(HTTP_STATUS.NOT_FOUND, labels.vendorNotFound);
  return vendor;
};

export const createCategoryService = async (data, userId) => {
  const vendor = await getVendorOrFail(data.vendor);
  // is vendor ki aakhri category ka code uthao, us se agla banao (har vendor ke andar 01, 02 ...)
  const lastCode = await categoryRepository.findLastCode(vendor._id);
  const code = getNextCategoryCode(lastCode);
  const newCategory = await categoryRepository.create({
    ...data,
    code,
    mastercode: buildMasterCode(vendor.code, code),
    userId,
  });
  return newCategory;
};

// sab categories ek saath save hongi, koi ek bhi fail hui to koi save nahi hogi
export const bulkCreateCategoryService = async (data, userId) => {
  const { categories } = data;

  // saare vendors ek hi query me lao, koi missing ho to pehle hi bata do
  const vendorIds = [...new Set(categories.map((c) => c.vendor))];
  const vendors = await vendorRepository.findByIds(vendorIds);
  const vendorCodes = new Map(vendors.map((v) => [String(v._id), v.code]));
  const missing = vendorIds.filter((id) => !vendorCodes.has(id));
  if (missing.length)
    throw new AppError(
      HTTP_STATUS.NOT_FOUND,
      `${labels.vendorNotFound}: ${missing.join(", ")}`,
    );

  // jo (vendor + naam) DB me pehle se hain unki list ek saath bata do
  const existing = await categoryRepository.findExisting(categories);
  if (existing.length) {
    const taken = existing.map(
      (e) =>
        `"${e.CategoryName}" (vendor ${vendorCodes.get(String(e.vendor))})`,
    );
    throw new AppError(
      HTTP_STATUS.CONFLICT,
      `${labels.categoryAlreadyExists}: ${taken.join(", ")}`,
    );
  }

  const session = await mongoose.startSession();
  try {
    let created;
    await session.withTransaction(async () => {
      // har vendor ka apna counter: us vendor ka aakhri code DB se, phir list ke har row par +1
      const lastCodes = new Map();
      for (const id of vendorIds)
        lastCodes.set(id, await categoryRepository.findLastCode(id, session));

      const docs = categories.map((c) => {
        const code = getNextCategoryCode(lastCodes.get(c.vendor));
        lastCodes.set(c.vendor, code);
        return {
          ...c,
          code,
          mastercode: buildMasterCode(vendorCodes.get(c.vendor), code),
          createdBy: userId,
        };
      });
      created = await categoryRepository.insertMany(docs, session);
    });
    return created;
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000)
      throw new AppError(HTTP_STATUS.CONFLICT, labels.categoryAlreadyExists);
    throw error;
  } finally {
    session.endSession();
  }
};

export const updateCategoryService = async (data, userId) => {
  const { categoryId, ...fields } = data;
  const record = await categoryRepository.findById(categoryId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.categoryNotFound);

  // vendor badla to naye vendor ke andar agla code lo aur master code dobara banao
  // (purana code naye vendor me pehle se use ho sakta hai)
  if (fields.vendor && String(fields.vendor) !== String(record.vendor)) {
    const vendor = await getVendorOrFail(fields.vendor);
    const lastCode = await categoryRepository.findLastCode(vendor._id);
    fields.code = getNextCategoryCode(lastCode);
    fields.mastercode = buildMasterCode(vendor.code, fields.code);
  }

  const updatedCategory = await categoryRepository.updateById({
    ...fields,
    _id: categoryId,
    userId,
  });
  return updatedCategory;
};

export const deleteCategoryService = async (data, userId) => {
  const { categoryId } = data;
  const record = await categoryRepository.findById(categoryId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.categoryNotFound);
  const deletedCategory = await categoryRepository.deleteById({
    _id: categoryId,
    userId,
  });
  return deletedCategory;
};

export const categoryListService = async () => {
  const records = await categoryRepository.findAll();
  return records;
};
