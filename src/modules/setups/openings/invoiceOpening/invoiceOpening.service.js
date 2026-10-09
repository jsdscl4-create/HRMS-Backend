import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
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
      const client = String(item?.Client?._id || item?.Client || "").trim();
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

export const createInvoiceOpeningService = async (data, userId) => {
  const lines = buildInvoiceLines(data.InvoiceData);
  const existing = await invoiceOpeningRepository.findActiveByDateRange(
    data.DateStart,
    data.DateEnd,
  );

  if (existing) {
    await invoiceOpeningRepository.appendInvoices({
      _id: existing._id,
      InvoiceData: lines,
      userId,
    });
    const record = await invoiceOpeningRepository.findDetailedById(existing._id);
    return { record, created: false };
  }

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
  await invoiceOpeningRepository.updateById({
    ...data,
    InvoiceData: buildInvoiceLines(data.InvoiceData),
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

export const invoiceOpeningRemainingService = async () => {
  const records = await invoiceOpeningRepository.findAll();
  return records.flatMap((record) =>
    (record.InvoiceData || []).filter((item) => item?.RemaingAmount !== "0"),
  );
};
