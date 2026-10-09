import mongoose from "mongoose";
import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import {
  buildMasterSkuMasterCode,
  getNextMasterSkuCode,
} from "../../../../utils/masterSkuCode.js";
import { BrandRepository } from "../brand/brand.repository.js";
import { MasterSkuRepository } from "./masterSku.repository.js";

const masterSkuRepository = new MasterSkuRepository();
const brandRepository = new BrandRepository();

// brand maujood (aur delete na hua) hona chahiye, warna master code nahi ban sakta
const getBrandOrFail = async (brandId) => {
  const brand = await brandRepository.findById(brandId);
  if (!brand) throw new AppError(HTTP_STATUS.NOT_FOUND, labels.brandNotFound);
  return brand;
};

export const createMasterSkuService = async (data, userId) => {
  const brand = await getBrandOrFail(data.Brand);
  // is brand ki aakhri master sku ka code uthao, us se agla banao (har brand ke andar 001, 002 ...)
  const lastCode = await masterSkuRepository.findLastCode(brand._id);
  const code = getNextMasterSkuCode(lastCode);
  const newMasterSku = await masterSkuRepository.create({
    ...data,
    code,
    mastercode: buildMasterSkuMasterCode(brand.mastercode, code),
    userId,
  });
  return newMasterSku;
};

// sab master skus ek saath save honge, koi ek bhi fail hua to koi save nahi hoga
export const bulkCreateMasterSkuService = async (data, userId) => {
  const { masterSkus } = data;

  // saare brands ek hi query me lao, koi missing ho to pehle hi bata do
  const brandIds = [...new Set(masterSkus.map((m) => m.Brand))];
  const brands = await brandRepository.findByIds(brandIds);
  const masterCodes = new Map(brands.map((b) => [String(b._id), b.mastercode]));
  const missing = brandIds.filter((id) => !masterCodes.has(id));
  if (missing.length)
    throw new AppError(
      HTTP_STATUS.NOT_FOUND,
      `${labels.brandNotFound}: ${missing.join(", ")}`,
    );

  // jo (brand + naam) DB me pehle se hain unki list ek saath bata do
  const existing = await masterSkuRepository.findExisting(masterSkus);
  if (existing.length) {
    const taken = existing.map(
      (e) =>
        `"${e.MasterSkuName}" (brand ${masterCodes.get(String(e.Brand))})`,
    );
    throw new AppError(
      HTTP_STATUS.CONFLICT,
      `${labels.masterSkuAlreadyExists}: ${taken.join(", ")}`,
    );
  }

  const session = await mongoose.startSession();
  try {
    let created;
    await session.withTransaction(async () => {
      // har brand ka apna counter: us brand ka aakhri code DB se, phir list ke har row par +1
      const lastCodes = new Map();
      for (const id of brandIds)
        lastCodes.set(id, await masterSkuRepository.findLastCode(id, session));

      const docs = masterSkus.map((m) => {
        const code = getNextMasterSkuCode(lastCodes.get(m.Brand));
        lastCodes.set(m.Brand, code);
        return {
          ...m,
          code,
          mastercode: buildMasterSkuMasterCode(masterCodes.get(m.Brand), code),
          createdBy: userId,
        };
      });
      created = await masterSkuRepository.insertMany(docs, session);
    });
    return created;
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000)
      throw new AppError(HTTP_STATUS.CONFLICT, labels.masterSkuAlreadyExists);
    throw error;
  } finally {
    session.endSession();
  }
};

export const updateMasterSkuService = async (data, userId) => {
  const { masterSkuId, ...fields } = data;
  const record = await masterSkuRepository.findById(masterSkuId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.masterSkuNotFound);

  // brand badla to naye brand ke andar agla code lo aur master code dobara banao
  // (purana code naye brand me pehle se use ho sakta hai)
  if (fields.Brand && String(fields.Brand) !== String(record.Brand)) {
    const brand = await getBrandOrFail(fields.Brand);
    const lastCode = await masterSkuRepository.findLastCode(brand._id);
    fields.code = getNextMasterSkuCode(lastCode);
    fields.mastercode = buildMasterSkuMasterCode(brand.mastercode, fields.code);
  }

  const updatedMasterSku = await masterSkuRepository.updateById({
    ...fields,
    _id: masterSkuId,
    userId,
  });
  return updatedMasterSku;
};

export const deleteMasterSkuService = async (data, userId) => {
  const { masterSkuId } = data;
  const record = await masterSkuRepository.findById(masterSkuId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.masterSkuNotFound);
  const deletedMasterSku = await masterSkuRepository.deleteById({
    _id: masterSkuId,
    userId,
  });
  return deletedMasterSku;
};

export const masterSkuListService = async () => {
  const records = await masterSkuRepository.findAll();
  return records;
};
