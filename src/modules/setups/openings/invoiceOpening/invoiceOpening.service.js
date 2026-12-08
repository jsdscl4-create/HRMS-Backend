import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { idOf } from "../../../../utils/objectId.js";
import { InvoiceOpeningRepository } from "./invoiceOpening.repository.js";

const invoiceOpeningRepository = new InvoiceOpeningRepository();

const loadRecord = async (invoiceOpeningId) => {
  const record = await invoiceOpeningRepository.findById(invoiceOpeningId);
  if (!record) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.invoiceOpeningNotFound);
  }
  return record;
};

export const buildInvoiceLines = (rows = []) =>
  rows
    .map((item) => {
      const client = idOf(item?.Client);
      if (!client) return null;
      const { Client, id, Amount, Invoice, RemaingAmount, ...rest } = item;
      return {
        ...rest,
        ...(id !== undefined ? { id } : {}),
        Client: client,
        Invoice:
          Invoice === undefined || Invoice === null ? "" : String(Invoice).trim(),
        Amount: Number(Amount || 0),
        ...(RemaingAmount !== undefined ? { RemaingAmount } : {}),
      };
    })
    .filter(Boolean);

const invoiceKey = (value) => String(value ?? "").trim().toLowerCase();

const assertUniqueInvoices = async (lines, excludeId) => {
  const seen = new Set();
  for (const row of lines) {
    const key = invoiceKey(row?.Invoice);
    if (!key) continue;
    if (seen.has(key)) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        labels.invoiceOpeningInvoiceDuplicate,
      );
    }
    seen.add(key);
  }

  const used = await invoiceOpeningRepository.findInvoiceLines(excludeId);
  const usedKeys = new Set(
    used.map((row) => invoiceKey(row?.Invoice)).filter(Boolean),
  );
  if (
    lines.some((row) => {
      const key = invoiceKey(row?.Invoice);
      return key && usedKeys.has(key);
    })
  ) {
    throw new AppError(
      HTTP_STATUS.CONFLICT,
      labels.invoiceOpeningInvoiceDuplicate,
    );
  }
};

export const createInvoiceOpeningService = async (data, userId) => {
  const lines = buildInvoiceLines(data.InvoiceData);
  const existing = await invoiceOpeningRepository.findActiveByDateRange(
    data.DateStart,
    data.DateEnd,
  );

  if (existing) {
    await assertUniqueInvoices(lines);
    await invoiceOpeningRepository.appendInvoices({
      _id: existing._id,
      InvoiceData: lines,
      userId,
    });
    const record = await invoiceOpeningRepository.findDetailedById(existing._id);
    return { record, created: false };
  }

  await assertUniqueInvoices(lines);

  const created = await invoiceOpeningRepository.create({
    ...data,
    InvoiceData: lines,
    userId,
  });
  const record = await invoiceOpeningRepository.findDetailedById(created._id);
  return { record, created: true };
};

export const updateInvoiceOpeningService = async (data, userId) => {
  const { invoiceOpeningId } = data;
  await loadRecord(invoiceOpeningId);
  const lines = buildInvoiceLines(data.InvoiceData);
  await assertUniqueInvoices(lines, invoiceOpeningId);
  await invoiceOpeningRepository.updateById({
    ...data,
    InvoiceData: lines,
    _id: invoiceOpeningId,
    userId,
  });
  return await invoiceOpeningRepository.findDetailedById(invoiceOpeningId);
};

export const deleteInvoiceOpeningService = async (data, userId) => {
  const { invoiceOpeningId } = data;
  await loadRecord(invoiceOpeningId);
  await invoiceOpeningRepository.deleteById({
    _id: invoiceOpeningId,
    userId,
  });
  return await invoiceOpeningRepository.findDetailedById(invoiceOpeningId);
};

export const invoiceOpeningListService = async () => {
  return await invoiceOpeningRepository.findAll();
};

export const invoiceOpeningDetailService = async (invoiceOpeningId) => {
  const record =
    await invoiceOpeningRepository.findDetailedById(invoiceOpeningId);
  if (!record) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.invoiceOpeningNotFound);
  }
  return record;
};

export const invoiceOpeningRemainingService = async () => {
  const records = await invoiceOpeningRepository.findAll();
  return records.flatMap((record) =>
    (record.InvoiceData || []).filter((item) => item?.RemaingAmount !== "0"),
  );
};
