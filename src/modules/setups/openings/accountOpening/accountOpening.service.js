import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { idOf } from "../../../../utils/objectId.js";
import { AccountOpeningRepository } from "./accountOpening.repository.js";

const accountOpeningRepository = new AccountOpeningRepository();

const loadRecord = async (accountOpeningId) => {
  const record = await accountOpeningRepository.findById(accountOpeningId);
  if (!record) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.accountOpeningNotFound);
  }
  return record;
};

const asRows = (value) => {
  if (Array.isArray(value)) return value;
  if (value && typeof value === "object") return Object.values(value);
  return [];
};

const plainRow = (row) =>
  typeof row?.toObject === "function" ? row.toObject() : row;

const accountIdOf = (row) => idOf(row?.Account);

const buildStoreRows = (Account, StoreBalances = []) =>
  StoreBalances.map((item) => {
    const store = String(item.store || item.Store || "0");
    const debit = Number(item.Debit || 0);
    const credit = Number(item.Credit || 0);
    if (debit === 0 && credit === 0) return null;
    return {
      id: `${Account}||${store}`,
      Account,
      store,
      Store: store,
      Debit: debit,
      Credit: credit,
    };
  }).filter(Boolean);

export const createAccountOpeningService = async (data, userId) => {
  const created = await accountOpeningRepository.create({ ...data, userId });
  return await accountOpeningRepository.findDetailedById(created._id);
};

export const updateAccountOpeningService = async (data, userId) => {
  const { accountOpeningId } = data;
  await loadRecord(accountOpeningId);
  await accountOpeningRepository.updateById({
    ...data,
    _id: accountOpeningId,
    userId,
  });
  return await accountOpeningRepository.findDetailedById(accountOpeningId);
};

export const deleteAccountOpeningService = async (data, userId) => {
  const { accountOpeningId } = data;
  await loadRecord(accountOpeningId);
  await accountOpeningRepository.deleteById({
    _id: accountOpeningId,
    userId,
  });
  return await accountOpeningRepository.findDetailedById(accountOpeningId);
};

export const saveSundryCreditorAccountOpeningService = async (data, userId) => {
  const { DateStart, DateEnd, Account, StoreBalances } = data;
  const storeRows = buildStoreRows(Account, StoreBalances);
  const existing = await accountOpeningRepository.findActiveByDateRange(
    DateStart,
    DateEnd,
  );

  if (!existing) {
    const created = await accountOpeningRepository.create({
      DateStart,
      DateEnd,
      Status: "Open",
      AccountsData: storeRows,
      userId,
    });
    const record = await accountOpeningRepository.findDetailedById(created._id);
    return { record, created: true };
  }

  const rest = asRows(existing.AccountsData)
    .map(plainRow)
    .filter((row) => accountIdOf(row) !== String(Account));

  await accountOpeningRepository.replaceAccountsData({
    _id: existing._id,
    AccountsData: [...rest, ...storeRows],
    userId,
  });
  const record = await accountOpeningRepository.findDetailedById(existing._id);
  return { record, created: false };
};

export const accountOpeningListService = async () => {
  return await accountOpeningRepository.findAll();
};
