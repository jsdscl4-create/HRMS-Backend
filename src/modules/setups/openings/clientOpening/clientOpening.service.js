import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { idOf } from "../../../../utils/objectId.js";
import { ClientOpeningRepository } from "./clientOpening.repository.js";

const clientOpeningRepository = new ClientOpeningRepository();

const loadRecord = async (clientOpeningId) => {
  const record = await clientOpeningRepository.findById(clientOpeningId);
  if (!record) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.clientOpeningNotFound);
  }
  return record;
};

export const buildClientLines = (rows = []) =>
  rows
    .map((item) => {
      const client = idOf(item?.Client);
      if (!client) return null;
      const store = idOf(item?.store);
      const line = {
        Client: client,
        Debit: Number(item?.Debit || 0),
        Credit: Number(item?.Credit || 0),
      };
      if (store && store !== "0") line.store = store;
      return line;
    })
    .filter(Boolean);

export const createClientOpeningService = async (data, userId) => {
  const lines = buildClientLines(data.ClientData);
  const existing = await clientOpeningRepository.findActiveByDateRange(
    data.DateStart,
    data.DateEnd,
  );

  if (existing) {
    await clientOpeningRepository.appendClients({
      _id: existing._id,
      ClientData: lines,
      userId,
    });
    const record = await clientOpeningRepository.findDetailedById(existing._id);
    return { record, created: false };
  }

  const created = await clientOpeningRepository.create({
    ...data,
    ClientData: lines,
    userId,
  });
  const record = await clientOpeningRepository.findDetailedById(created._id);
  return { record, created: true };
};

export const updateClientOpeningService = async (data, userId) => {
  const { clientOpeningId } = data;
  await loadRecord(clientOpeningId);
  await clientOpeningRepository.updateById({
    ...data,
    ClientData: buildClientLines(data.ClientData),
    _id: clientOpeningId,
    userId,
  });
  return await clientOpeningRepository.findDetailedById(clientOpeningId);
};

export const deleteClientOpeningService = async (data, userId) => {
  const { clientOpeningId } = data;
  await loadRecord(clientOpeningId);
  await clientOpeningRepository.deleteById({
    _id: clientOpeningId,
    userId,
  });
  return await clientOpeningRepository.findDetailedById(clientOpeningId);
};

export const clientOpeningListService = async () => {
  return await clientOpeningRepository.findAll();
};

export const clientOpeningDetailService = async (clientOpeningId) => {
  const record =
    await clientOpeningRepository.findDetailedById(clientOpeningId);
  if (!record) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.clientOpeningNotFound);
  }
  return record;
};
