import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { notDeleted } from "../../../../utils/notDeleted.js";
import { idOf } from "../../../../utils/objectId.js";
import {
  findSiteLocationId,
  primaryStoreLocationId,
} from "../../../../utils/storeLocations.js";
import { Store } from "../../userSetups/store/store.model.js";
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

const resolveLocationForStore = async (storeId) => {
  const sid = String(storeId || "").trim();
  if (!sid || sid === "0") return findSiteLocationId();
  const store = await Store.findOne({ _id: sid, ...notDeleted })
    .select("Location")
    .lean();
  return primaryStoreLocationId(store) || "";
};

const buildStoreRows = async (Account, StoreBalances = []) => {
  const rows = [];
  for (const item of StoreBalances) {
    const store = String(item.store || item.Store || "0");
    const debit = Number(item.Debit || 0);
    const credit = Number(item.Credit || 0);
    if (debit === 0 && credit === 0) continue;
    const Location =
      String(item.Location || item.location || "").trim() ||
      (await resolveLocationForStore(store));
    rows.push({
      id: `${Account}||${store}`,
      Account,
      store: store === "0" ? undefined : store,
      Store: store === "0" ? undefined : store,
      ...(Location ? { Location, location: Location } : {}),
      Debit: debit,
      Credit: credit,
    });
  }
  return rows;
};

/** Ensure every AccountsData line has Location (Site for HO / blank store). */
export const ensureAccountsDataLocations = async (AccountsData = []) => {
  const rows = asRows(AccountsData).map(plainRow);
  if (!rows.length) return rows;
  const [stores, siteId] = await Promise.all([
    Store.find(notDeleted).select("_id Location").lean(),
    findSiteLocationId(),
  ]);
  const locByStore = new Map(
    stores.map((s) => [String(s._id), primaryStoreLocationId(s)]),
  );
  return rows.map((row) => {
    if (row.Location || row.location) {
      const loc = String(row.Location || row.location);
      return { ...row, Location: loc, location: loc };
    }
    const store = String(row.store || row.Store || "0").trim();
    const Location =
      !store || store === "0" ? siteId : locByStore.get(store) || "";
    if (!Location) return row;
    return { ...row, Location, location: Location };
  });
};

export const createAccountOpeningService = async (data, userId) => {
  const AccountsData = await ensureAccountsDataLocations(data.AccountsData);
  const created = await accountOpeningRepository.create({
    ...data,
    AccountsData,
    userId,
  });
  return await accountOpeningRepository.findDetailedById(created._id);
};

export const updateAccountOpeningService = async (data, userId) => {
  const { accountOpeningId } = data;
  await loadRecord(accountOpeningId);
  const AccountsData = data.AccountsData
    ? await ensureAccountsDataLocations(data.AccountsData)
    : undefined;
  await accountOpeningRepository.updateById({
    ...data,
    ...(AccountsData ? { AccountsData } : {}),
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
  const storeRows = await buildStoreRows(Account, StoreBalances);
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

export const accountOpeningDetailService = async (accountOpeningId) => {
  const record =
    await accountOpeningRepository.findDetailedById(accountOpeningId);
  if (!record) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.accountOpeningNotFound);
  }
  return record;
};
