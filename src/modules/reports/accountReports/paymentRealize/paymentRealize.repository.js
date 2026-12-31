import {
  mapPaymentRealizeStatus,
  paymentRealizeHeadOfficeStoreId,
} from "../../../../constants/PaymentRealize.constants.js";
import { oidList } from "../../../../utils/reportLookups.js";
import { Administrative } from "../../../setups/accountSetups/administrative/administrative.model.js";
import { ChartOfAccount } from "../../../setups/accountSetups/chartOfAccount/chartOfAccount.model.js";
import { City } from "../../../setups/distributorSetups/city/city.model.js";
import { Distributor } from "../../../setups/distributorSetups/distributor/distributor.model.js";
import { DistributorOrderBooker } from "../../../setups/distributorSetups/distributorOrderBooker/distributorOrderBooker.model.js";
import { Store } from "../../../setups/userSetups/store/store.model.js";
import { PaymentReceived } from "../../../transactions/paymentReceived/paymentReceived.model.js";
import { voucherAmountExpr } from "../../../../utils/voucherAmount.js";

const text = (value) => String(value ?? "").trim();

const numExpr = (field) => voucherAmountExpr(field);

let indexesReady = false;

export class PaymentRealizeRepository {
  async ensureIndexes() {
    if (indexesReady) return;
    try {
      await Promise.all([
        PaymentReceived.collection.createIndex({
          ReciptDate: 1,
          ReciptMainAccount: 1,
        }),
        PaymentReceived.collection.createIndex({ ReciptDate: 1, status: 1 }),
      ]);
    } catch {
      // Index create may race.
    }
    indexesReady = true;
  }

  /** BankAccountFrom..To as 5-digit prefixes (legacy Administrative). */
  async bankAccountPrefixes() {
    const admin =
      (await Administrative.collection.findOne(
        {},
        { projection: { BankAccountFrom: 1, BankAccountTo: 1, bankAccountSeries: 1 } },
      )) || {};
    const fromRaw = admin.BankAccountFrom ?? admin.bankAccountSeries ?? "10202";
    const toRaw = admin.BankAccountTo ?? admin.bankAccountSeries ?? fromRaw;
    const from = Number(fromRaw);
    const to = Number(toRaw);
    if (!Number.isFinite(from) || !Number.isFinite(to)) {
      const series = text(fromRaw) || "10202";
      return [series.padStart(5, "0")];
    }
    const start = Math.min(from, to);
    const end = Math.max(from, to);
    const prefixes = [];
    for (let i = start; i <= end; i += 1) {
      prefixes.push(String(i).padStart(5, "0"));
    }
    return prefixes;
  }

  async findBankAccounts() {
    const prefixes = await this.bankAccountPrefixes();
    if (!prefixes.length) return [];
    const regex = new RegExp(`^(${prefixes.join("|")})`);
    return ChartOfAccount.collection
      .find(
        {
          Stage: "4",
          AccountCode: { $regex: regex },
          softDelete: { $ne: true },
          isActive: { $ne: false },
        },
        { projection: { AccountCode: 1, AccountName: 1 } },
      )
      .sort({ AccountCode: 1 })
      .toArray();
  }

  async findStores() {
    return Store.collection
      .find(
        { softDelete: { $ne: true } },
        { projection: { StoreName: 1 } },
      )
      .sort({ StoreName: 1 })
      .toArray();
  }

  async findAccountById(accountId) {
    if (!accountId) return null;
    const ids = oidList([accountId]);
    return ChartOfAccount.collection.findOne(
      { _id: { $in: ids } },
      { projection: { AccountCode: 1, AccountName: 1 } },
    );
  }

  async findRawLines({ startDate, endDate, accountId, storeId, storeIds }) {
    const match = {
      ReciptDate: { $gte: startDate, $lte: endDate },
    };
    if (accountId) {
      match.ReciptMainAccount = { $in: oidList([accountId]) };
    }

    const storeMatch = (() => {
      const scoped = Array.isArray(storeIds) && storeIds.length ? storeIds : null;
      if (scoped) {
        const values = oidList(scoped.filter((id) => id !== "0"));
        if (scoped.map(String).includes("0")) values.push("0");
        return values.length ? { "ReciptData.store": { $in: values } } : { "ReciptData.store": { $in: [] } };
      }
      if (storeId == null) return null;
      if (storeId === paymentRealizeHeadOfficeStoreId) {
        return { "ReciptData.store": "0" };
      }
      return { "ReciptData.store": { $in: oidList([storeId]) } };
    })();

    const pipeline = [
      { $match: match },
      { $unwind: "$ReciptData" },
      ...(storeMatch ? [{ $match: storeMatch }] : []),
      {
        $project: {
          _id: 0,
          Account: "$ReciptMainAccount",
          ReciptMainAccount: "$ReciptMainAccount",
          VoucherNumber: "$ReciptNumber",
          VoucherDate: "$ReciptDate",
          status: "$status",
          Client: "$ReciptData.Client",
          Store: "$ReciptData.store",
          Credit: numExpr("$ReciptData.Credit"),
          Debit: numExpr("$ReciptData.Debit"),
          Ref: { $ifNull: ["$ReciptData.ClientRef2", ""] },
          Narration: { $ifNull: ["$ReciptData.Narration", ""] },
          Type: { $literal: "Voucher" },
        },
      },
      { $sort: { VoucherDate: 1, VoucherNumber: 1 } },
    ];

    return PaymentReceived.collection
      .aggregate(pipeline, { allowDiskUse: true })
      .toArray();
  }

  async loadLookups(lines = []) {
    const clientIds = new Set();
    const accountIds = new Set();
    const storeIds = new Set();

    for (const line of lines) {
      const clientId = text(line.Client);
      const accountId = text(line.ReciptMainAccount || line.Account);
      const storeId = text(line.Store);
      if (clientId) clientIds.add(clientId);
      if (accountId) accountIds.add(accountId);
      if (storeId && storeId !== "0") storeIds.add(storeId);
    }

    const distributors = clientIds.size
      ? await Distributor.collection
          .find(
            { _id: { $in: oidList([...clientIds]) } },
            {
              projection: {
                DistrbutorName: 1,
                OrderBooker: 1,
                City: 1,
              },
            },
          )
          .toArray()
      : [];

    const bookerIds = new Set();
    const cityIds = new Set();
    for (const dist of distributors) {
      const bookerId = text(dist.OrderBooker);
      const cityId = text(dist.City);
      if (bookerId) bookerIds.add(bookerId);
      if (cityId) cityIds.add(cityId);
    }

    const [bookers, cities, stores, accounts] = await Promise.all([
      bookerIds.size
        ? DistributorOrderBooker.collection
            .find(
              { _id: { $in: oidList([...bookerIds]) } },
              { projection: { OrderBookerName: 1 } },
            )
            .toArray()
        : [],
      cityIds.size
        ? City.collection
            .find(
              { _id: { $in: oidList([...cityIds]) } },
              { projection: { CityName: 1 } },
            )
            .toArray()
        : [],
      storeIds.size
        ? Store.collection
            .find(
              { _id: { $in: oidList([...storeIds]) } },
              { projection: { StoreName: 1 } },
            )
            .toArray()
        : [],
      accountIds.size
        ? ChartOfAccount.collection
            .find(
              { _id: { $in: oidList([...accountIds]) } },
              { projection: { AccountCode: 1, AccountName: 1 } },
            )
            .toArray()
        : [],
    ]);

    const toMap = (docs) => new Map(docs.map((doc) => [String(doc._id), doc]));
    return {
      distributorById: toMap(distributors),
      bookerById: toMap(bookers),
      cityById: toMap(cities),
      storeById: toMap(stores),
      accountById: toMap(accounts),
    };
  }
}

export const enrichPaymentRealizeRow = (line, lookups) => {
  const clientId = text(line.Client);
  const storeId = text(line.Store);
  const accountId = text(line.ReciptMainAccount || line.Account);
  const distributor = lookups.distributorById.get(clientId);
  const bookerId = text(distributor?.OrderBooker);
  const cityId = text(distributor?.City);
  const booker = bookerId ? lookups.bookerById.get(bookerId) : null;
  const city = cityId ? lookups.cityById.get(cityId) : null;
  const store =
    storeId === paymentRealizeHeadOfficeStoreId
      ? { StoreName: "Head Office" }
      : lookups.storeById.get(storeId);
  const account = lookups.accountById.get(accountId);

  const rawCredit = Number(line.Credit) || 0;
  const rawDebit = Number(line.Debit) || 0;

  return {
    date: text(line.VoucherDate),
    voucherNo: text(line.VoucherNumber),
    Account: text(account?.AccountName),
    Client: text(distributor?.DistrbutorName),
    refDate: text(line.Ref),
    Narration: text(line.Narration),
    rawCredit,
    rawDebit,
    Status: mapPaymentRealizeStatus(line.status),
    OrderBooker: text(booker?.OrderBookerName),
    City: text(city?.CityName),
    Store: text(store?.StoreName) || (storeId === "0" ? "Head Office" : ""),
    accountCode: text(account?.AccountCode),
    accountId,
    storeId,
    clientId,
  };
};
