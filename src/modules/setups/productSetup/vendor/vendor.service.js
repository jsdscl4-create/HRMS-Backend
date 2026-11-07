import mongoose from "mongoose";
import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { getNextVendorCode } from "../../../../utils/vendorCode.js";
import { VendorRepository } from "./vendor.repository.js";

const vendorRepository = new VendorRepository();

const UNIQUE_FIELDS = ["VendorName", "ShortCode", "salesFlowRef"];

const norm = (value) => String(value ?? "").trim().toLowerCase();

const conflictMessage = (vendors, existing) => {
  const taken = UNIQUE_FIELDS.flatMap((field) => {
    const inDb = new Map();
    existing.forEach((row) => {
      const key = norm(row[field]);
      if (key) inDb.set(key, row);
    });
    return vendors
      .map((vendor) => vendor[field])
      .filter((value) => value !== undefined && value !== null && value !== "")
      .filter((value) => inDb.has(norm(value)))
      .map((value) => {
        const row = inDb.get(norm(value));
        const deleted = row?.softDelete ? " (deleted)" : "";
        return `${field} "${value}"${deleted}`;
      });
  });
  const uniqueTaken = [...new Set(taken)];
  return uniqueTaken.length
    ? `${labels.vendorAlreadyExists}: ${uniqueTaken.join(", ")}`
    : labels.vendorAlreadyExists;
};

const duplicateKeyMessage = (error) => {
  const keyValue =
    error?.keyValue ||
    error?.cause?.keyValue ||
    error?.writeErrors?.[0]?.err?.keyValue ||
    error?.writeErrors?.[0]?.keyValue;

  if (keyValue && typeof keyValue === "object") {
    const parts = Object.entries(keyValue).map(
      ([field, value]) => `${field} "${value}"`,
    );
    if (parts.length) {
      return `${labels.vendorAlreadyExists}: ${parts.join(", ")}`;
    }
  }

  const errmsg = String(
    error?.errmsg ||
      error?.message ||
      error?.writeErrors?.[0]?.errmsg ||
      error?.cause?.message ||
      "",
  );
  const dup = errmsg.match(/dup key:\s*\{([^}]+)\}/i);
  if (dup?.[1]) {
    return `${labels.vendorAlreadyExists}: ${dup[1].trim()}`;
  }
  if (errmsg.includes("E11000")) {
    return `${labels.vendorAlreadyExists}: ${errmsg}`;
  }
  return labels.vendorAlreadyExists;
};

export const createVendorService = async (data, userId) => {
  const values = Object.fromEntries(
    UNIQUE_FIELDS.map((field) => [
      field,
      data[field] !== undefined && data[field] !== "" ? [data[field]] : [],
    ]),
  );
  const existing = await vendorRepository.findExisting(values);
  console.log(existing, "existing---->");
  const active = existing.filter((row) => !row.softDelete);
  if (active.length) {
    throw new AppError(
      HTTP_STATUS.CONFLICT,
      conflictMessage([data], active),
    );
  }
  if (existing.length) {
    await vendorRepository.releaseUniqueFields(existing);
  }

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

  const values = Object.fromEntries(
    UNIQUE_FIELDS.map((field) => [
      field,
      vendors.map((vendor) => vendor[field]).filter((value) => value !== undefined && value !== ""),
    ]),
  );
  const existing = await vendorRepository.findExisting(values);
  const active = existing.filter((row) => row.softDelete !== true);
  const softDeleted = existing.filter((row) => row.softDelete === true);

  if (active.length) {
    throw new AppError(
      HTTP_STATUS.CONFLICT,
      conflictMessage(vendors, active),
    );
  }

  const session = await mongoose.startSession();
  try {
    let created;
    await session.withTransaction(async () => {
      // Always release soft-deleted rows that still hold these unique keys
      if (softDeleted.length) {
        await vendorRepository.releaseUniqueFields(softDeleted, session);
      }
      // Re-check after release (same session) in case another active row owns the key
      const stillThere = await vendorRepository.findExisting(values, session);
      const stillActive = stillThere.filter((row) => row.softDelete !== true);
      if (stillActive.length) {
        throw new AppError(
          HTTP_STATUS.CONFLICT,
          conflictMessage(vendors, stillActive),
        );
      }
      const leftoverSoft = stillThere.filter((row) => row.softDelete === true);
      if (leftoverSoft.length) {
        await vendorRepository.releaseUniqueFields(leftoverSoft, session);
      }

      let lastCode = await vendorRepository.findLastCode(session);
      const docs = vendors.map((vendor) => {
        lastCode = getNextVendorCode(lastCode);
        return { ...vendor, code: lastCode, createdBy: userId };
      });
      created = await vendorRepository.insertMany(docs, session);
    });
    return created;
  } catch (error) {
    if (error instanceof AppError) throw error;
    const code = error?.code ?? error?.cause?.code ?? error?.writeErrors?.[0]?.code;
    if (code === 11000) {
      throw new AppError(HTTP_STATUS.CONFLICT, duplicateKeyMessage(error));
    }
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
