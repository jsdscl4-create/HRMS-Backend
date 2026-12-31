import mongoose from "mongoose";
import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import {
  buildCodeRef,
  buildSkuMasterCode,
  getNextSkuCode,
  vendorShortCodeOf,
} from "../../../../utils/skuCode.js";
import { MasterSkuRepository } from "../masterSku/masterSku.repository.js";
import { SkuRepository } from "./sku.repository.js";

const skuRepository = new SkuRepository();
const masterSkuRepository = new MasterSkuRepository();

// master sku maujood (aur delete na hui) honi chahiye, warna master code nahi ban sakta
const getMasterSkuOrFail = async (masterSkuId) => {
  const masterSku = await masterSkuRepository.findByIdWithVendor(masterSkuId);
  if (!masterSku)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.masterSkuNotFound);
  return masterSku;
};

export const createSkuService = async (data, userId) => {
  const masterSku = await getMasterSkuOrFail(data.MasterSKu);
  // is master sku ke aakhri sku ka code uthao, us se agla banao (har master sku ke andar 0001, 0002 ...)
  const lastCode = await skuRepository.findLastCode(masterSku._id);
  const code = getNextSkuCode(lastCode);
  const newSku = await skuRepository.create({
    ...data,
    code,
    mastercode: buildSkuMasterCode(masterSku.mastercode, code),
    CodeRef: buildCodeRef(vendorShortCodeOf(masterSku), data.salesFlowRef),
    userId,
  });
  return newSku;
};

// sab skus ek saath save honge, koi ek bhi fail hua to koi save nahi hoga
export const bulkCreateSkuService = async (data, userId) => {
  const { skus } = data;

  // saari master skus (vendor ke saath) ek hi query me lao, koi missing ho to pehle hi bata do
  const masterSkuIds = [...new Set(skus.map((s) => s.MasterSKu))];
  const masterSkus = await masterSkuRepository.findByIdsWithVendor(masterSkuIds);
  const byId = new Map(masterSkus.map((m) => [String(m._id), m]));
  const missing = masterSkuIds.filter((id) => !byId.has(id));
  if (missing.length)
    throw new AppError(
      HTTP_STATUS.NOT_FOUND,
      `${labels.masterSkuNotFound}: ${missing.join(", ")}`,
    );

  // har row ka CodeRef banao aur list ke andar repeat check karo
  const rows = skus.map((s) => ({
    ...s,
    CodeRef: buildCodeRef(
      vendorShortCodeOf(byId.get(s.MasterSKu)),
      s.salesFlowRef,
    ),
  }));
  const seenRefs = new Map();
  rows.forEach((r, i) => {
    if (r.CodeRef === undefined) return;
    if (seenRefs.has(r.CodeRef))
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        `Row ${i + 1}: CodeRef "${r.CodeRef}" is repeated (same as row ${seenRefs.get(r.CodeRef) + 1})`,
      );
    seenRefs.set(r.CodeRef, i);
  });

  // jo (master sku + naam + salesFlowRef) ya CodeRef DB me pehle se hain unki list ek saath bata do
  const codeRefs = [...seenRefs.keys()];
  const existing = await skuRepository.findExisting(rows, codeRefs);
  if (existing.length) {
    const rowKey = (m, name, ref) => `${m}|${name}|${ref ?? ""}`;
    const pairKeys = new Set(
      rows.map((r) => rowKey(r.MasterSKu, r.ProductName, r.salesFlowRef)),
    );
    const codeRefSet = new Set(codeRefs);
    const taken = existing.flatMap((e) => {
      const out = [];
      if (pairKeys.has(rowKey(e.MasterSKu, e.ProductName, e.salesFlowRef)))
        out.push(
          `"${e.ProductName}"${e.salesFlowRef ? ` / ${e.salesFlowRef}` : ""} (master SKU ${byId.get(String(e.MasterSKu))?.mastercode})`,
        );
      if (e.CodeRef && codeRefSet.has(e.CodeRef))
        out.push(`CodeRef "${e.CodeRef}"`);
      return out;
    });
    throw new AppError(
      HTTP_STATUS.CONFLICT,
      `${labels.skuAlreadyExists}: ${taken.join(", ")}`,
    );
  }

  const session = await mongoose.startSession();
  try {
    let created;
    await session.withTransaction(async () => {
      // har master sku ka apna counter: us master sku ka aakhri code DB se, phir list ke har row par +1
      const lastCodes = new Map();
      for (const id of masterSkuIds)
        lastCodes.set(id, await skuRepository.findLastCode(id, session));

      const docs = rows.map((r) => {
        const code = getNextSkuCode(lastCodes.get(r.MasterSKu));
        lastCodes.set(r.MasterSKu, code);
        return {
          ...r,
          code,
          mastercode: buildSkuMasterCode(byId.get(r.MasterSKu).mastercode, code),
          createdBy: userId,
        };
      });
      created = await skuRepository.insertMany(docs, session);
    });
    return created;
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 11000)
      throw new AppError(HTTP_STATUS.CONFLICT, labels.skuAlreadyExists);
    throw error;
  } finally {
    session.endSession();
  }
};

export const updateSkuService = async (data, userId) => {
  const { skuId, ...fields } = data;
  const record = await skuRepository.findById(skuId);
  if (!record) throw new AppError(HTTP_STATUS.NOT_FOUND, labels.skuNotFound);

  const masterSkuChanged =
    fields.MasterSKu && String(fields.MasterSKu) !== String(record.MasterSKu);

  // master sku ya salesFlowRef badla to master code / CodeRef dobara banao
  if (masterSkuChanged || fields.salesFlowRef !== undefined) {
    const masterSku = await getMasterSkuOrFail(
      masterSkuChanged ? fields.MasterSKu : record.MasterSKu,
    );
    // master sku badli to nayi master sku ke andar agla code lo (purana code wahan pehle se use ho sakta hai)
    if (masterSkuChanged) {
      const lastCode = await skuRepository.findLastCode(masterSku._id);
      fields.code = getNextSkuCode(lastCode);
      fields.mastercode = buildSkuMasterCode(masterSku.mastercode, fields.code);
    }
    // undefined ho sakta hai (short code ya salesFlowRef nahi), repository us case me CodeRef hata deta hai
    fields.CodeRef = buildCodeRef(
      vendorShortCodeOf(masterSku),
      fields.salesFlowRef ?? record.salesFlowRef,
    );
  }

  const updatedSku = await skuRepository.updateById({
    ...fields,
    _id: skuId,
    userId,
  });
  return updatedSku;
};

export const deleteSkuService = async (data, userId) => {
  const { skuId } = data;
  const record = await skuRepository.findById(skuId);
  if (!record) throw new AppError(HTTP_STATUS.NOT_FOUND, labels.skuNotFound);
  const deletedSku = await skuRepository.deleteById({ _id: skuId, userId });
  return deletedSku;
};

export const skuListService = async () => {
  const records = await skuRepository.findAll();
  return records;
};

export const skuOptionsService = async (params = {}) => {
  return await skuRepository.findOptions(params);
};
