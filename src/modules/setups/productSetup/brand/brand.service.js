import mongoose from "mongoose";
import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import {
  buildBrandMasterCode,
  getNextBrandCode,
} from "../../../../utils/brandCode.js";
import { CategoryRepository } from "../category/category.repository.js";
import { BrandRepository } from "./brand.repository.js";

const brandRepository = new BrandRepository();
const categoryRepository = new CategoryRepository();

// category maujood (aur delete na hui) honi chahiye, warna master code nahi ban sakta
const getCategoryOrFail = async (categoryId) => {
  const category = await categoryRepository.findById(categoryId);
  if (!category)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.categoryNotFound);
  return category;
};

export const createBrandService = async (data, userId) => {
  const category = await getCategoryOrFail(data.category);
  // is category ke aakhri brand ka code uthao, us se agla banao (har category ke andar 01, 02 ...)
  const lastCode = await brandRepository.findLastCode(category._id);
  const code = getNextBrandCode(lastCode);
  const newBrand = await brandRepository.create({
    ...data,
    code,
    mastercode: buildBrandMasterCode(category.mastercode, code),
    userId,
  });
  return newBrand;
};

// sab brands ek saath save honge, koi ek bhi fail hua to koi save nahi hoga
export const bulkCreateBrandService = async (data, userId) => {
  const { brands } = data;

  // saari categories ek hi query me lao, koi missing ho to pehle hi bata do
  const categoryIds = [...new Set(brands.map((b) => b.category))];
  const categories = await categoryRepository.findByIds(categoryIds);
  const masterCodes = new Map(
    categories.map((c) => [String(c._id), c.mastercode]),
  );
  const missing = categoryIds.filter((id) => !masterCodes.has(id));
  if (missing.length)
    throw new AppError(
      HTTP_STATUS.NOT_FOUND,
      `${labels.categoryNotFound}: ${missing.join(", ")}`,
    );

  // jo (category + naam) ya CodeRef DB me pehle se hain unki list ek saath bata do
  const codeRefs = brands.map((b) => b.CodeRef).filter((x) => x !== undefined);
  const existing = await brandRepository.findExisting(brands, codeRefs);
  if (existing.length) {
    const pairKeys = new Set(brands.map((b) => `${b.category}|${b.BrandName}`));
    const codeRefSet = new Set(codeRefs);
    const taken = existing.flatMap((e) => {
      const out = [];
      if (pairKeys.has(`${e.category}|${e.BrandName}`))
        out.push(
          `"${e.BrandName}" (category ${masterCodes.get(String(e.category))})`,
        );
      if (e.CodeRef && codeRefSet.has(e.CodeRef))
        out.push(`CodeRef "${e.CodeRef}"`);
      return out;
    });
    throw new AppError(
      HTTP_STATUS.CONFLICT,
      `${labels.brandAlreadyExists}: ${taken.join(", ")}`,
    );
  }

  const session = await mongoose.startSession();
  try {
    let created;
    await session.withTransaction(async () => {
      // har category ka apna counter: us category ka aakhri code DB se, phir list ke har row par +1
      const lastCodes = new Map();
      for (const id of categoryIds)
        lastCodes.set(id, await brandRepository.findLastCode(id, session));

      const docs = brands.map((b) => {
        const code = getNextBrandCode(lastCodes.get(b.category));
        lastCodes.set(b.category, code);
        return {
          ...b,
          code,
          mastercode: buildBrandMasterCode(masterCodes.get(b.category), code),
          createdBy: userId,
        };
      });
      created = await brandRepository.insertMany(docs, session);
    });
    return created;
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000)
      throw new AppError(HTTP_STATUS.CONFLICT, labels.brandAlreadyExists);
    throw error;
  } finally {
    session.endSession();
  }
};

export const updateBrandService = async (data, userId) => {
  const { brandId, ...fields } = data;
  const record = await brandRepository.findById(brandId);
  if (!record) throw new AppError(HTTP_STATUS.NOT_FOUND, labels.brandNotFound);

  // category badli to nayi category ke andar agla code lo aur master code dobara banao
  // (purana code nayi category me pehle se use ho sakta hai)
  if (fields.category && String(fields.category) !== String(record.category)) {
    const category = await getCategoryOrFail(fields.category);
    const lastCode = await brandRepository.findLastCode(category._id);
    fields.code = getNextBrandCode(lastCode);
    fields.mastercode = buildBrandMasterCode(category.mastercode, fields.code);
  }

  const updatedBrand = await brandRepository.updateById({
    ...fields,
    _id: brandId,
    userId,
  });
  return updatedBrand;
};

export const deleteBrandService = async (data, userId) => {
  const { brandId } = data;
  const record = await brandRepository.findById(brandId);
  if (!record) throw new AppError(HTTP_STATUS.NOT_FOUND, labels.brandNotFound);
  const deletedBrand = await brandRepository.deleteById({
    _id: brandId,
    userId,
  });
  return deletedBrand;
};

export const brandListService = async () => {
  const records = await brandRepository.findAll();
  return records;
};
