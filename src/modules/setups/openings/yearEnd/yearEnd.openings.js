import mongoose from "mongoose";
import { Voucher } from "../../../../model/voucher.model.js";
import { notDeleted } from "../../../../utils/notDeleted.js";
import {
  findSiteLocationId,
  primaryStoreLocationId,
} from "../../../../utils/storeLocations.js";
import { ChartOfAccount } from "../../accountSetups/chartOfAccount/chartOfAccount.model.js";
import { Store } from "../../userSetups/store/store.model.js";
import { AccountOpening } from "../accountOpening/accountOpening.model.js";
import { ClientOpening } from "../clientOpening/clientOpening.model.js";
import { VendorOpening } from "../vendorOpening/vendorOpening.model.js";
import { TransporterOpening } from "../transporterOpening/transporterOpening.model.js";
import {
  matchVoucherDateDayStages,
  pickStoreId,
  voucherDatePrefilter,
} from "./yearEnd.dates.js";
import {
  resolveVoucherAmount,
  voucherAmountExpr,
} from "../../../../utils/voucherAmount.js";

/**
 * Attach Location (Site id for HO / blank store; else store's primary location).
 */
const enrichRowsWithLocation = async (rows, storeFields = ["store", "Store"]) => {
  const list = Array.isArray(rows) ? rows : [];
  if (!list.length) return list;
  const [stores, siteId] = await Promise.all([
    Store.find(notDeleted).select("_id Location").lean(),
    findSiteLocationId(),
  ]);
  const locByStore = new Map(
    stores.map((s) => [String(s._id), primaryStoreLocationId(s)]),
  );
  return list.map((row) => {
    let storeId = "";
    for (const field of storeFields) {
      storeId = pickStoreId(row?.[field], storeId);
      if (storeId && storeId !== "0") break;
    }
    storeId = pickStoreId(row?.store, row?.Store) || storeId;
    const locationId =
      !storeId || storeId === "0"
        ? siteId
        : locByStore.get(String(storeId)) || "";
    if (!locationId) return row;
    return { ...row, Location: locationId, location: locationId };
  });
};

/**
 * FY voucher pipelines.
 * DB has mostly string VoucherDate (YYYY-MM-DD) and a few Date BSON rows.
 * Date-only prefilter drops string rows — use $or, then exact day-key filter.
 */
const voucherInFyStages = (oldStartDate, oldEndDate) => {
  const from = String(oldStartDate || "").slice(0, 10);
  const to = String(oldEndDate || "").slice(0, 10);
  const dateBounds = voucherDatePrefilter(from, to);
  return [
    {
      $match: {
        $or: [
          ...(dateBounds.VoucherDate ? [dateBounds] : []),
          { VoucherDate: { $gte: from, $lte: to } },
        ],
      },
    },
    ...matchVoucherDateDayStages(from, to),
  ];
};

const num = (value) => resolveVoucherAmount(value);

/** Normalize party ref (ObjectId / populated / string) → hex id or "". */
const partyIdOf = (value) => {
  if (value == null) return "";
  if (typeof value === "object") {
    const nested = value._id ?? value.id ?? "";
    return partyIdOf(nested);
  }
  const text = String(value).trim();
  if (
    !text ||
    text === "0" ||
    text === "null" ||
    text === "undefined" ||
    text === "[object Object]"
  ) {
    return "";
  }
  return text;
};

const isValidObjectId = (value) => {
  const id = partyIdOf(value);
  return Boolean(id) && mongoose.Types.ObjectId.isValid(id);
};

const storeRefOrOmit = (store) => {
  const id = partyIdOf(store);
  if (!id || id === "0" || !mongoose.Types.ObjectId.isValid(id)) {
    return undefined;
  }
  return id;
};

const debitCreditFromNet = (net) => ({
  Debit: net > 0 ? net : 0,
  Credit: net < 0 ? Math.abs(net) : 0,
});

const moneyConvert = (field) => voucherAmountExpr(field);

const storeWiseNorm = {
  $cond: {
    if: {
      $or: [
        { $eq: ["$VoucharData.store", null] },
        { $eq: ["$VoucharData.store", ""] },
        { $eq: ["$VoucharData.store", "0"] },
      ],
    },
    then: { $ifNull: ["$VoucharData.Store", "0"] },
    else: "$VoucharData.store",
  },
};

const isBsCode = (accountCode) => {
  const first = String(Number(accountCode) || accountCode || "").charAt(0);
  return first === "1" || first === "2";
};

const asRows = (data) => {
  if (Array.isArray(data)) return data;
  if (data && typeof data === "object") return Object.values(data);
  return [];
};

export const estimateOpeningCounts = async ({
  oldStartDate,
  oldEndDate,
  vendorAccountId = "",
  clientAccountId = "",
  vendorOpeningData = [],
  sundryCreditorAccountData = [],
}) => {
  const built = await buildNewYearOpenings({
    oldStartDate,
    oldEndDate,
    vendorAccountId,
    clientAccountId,
    vendorOpeningData,
    sundryCreditorAccountData,
  });
  return {
    accounts: built.accountsData.length,
    clients: built.clientData.length,
    vendors: built.vendorData.length,
    transporters: built.transporterData.length,
  };
};

export const buildNewYearOpenings = async ({
  oldStartDate,
  oldEndDate,
  vendorAccountId = "",
  clientAccountId = "",
  vendorOpeningData = [],
  sundryCreditorAccountData = [],
}) => {
  const storeWiseAccounts = new Set(
    [vendorAccountId, clientAccountId].filter(Boolean).map(String),
  );
  const isStoreWiseAccount = (id) => storeWiseAccounts.has(String(id || ""));

  const [oldAccountOpening, allAccounts, accountVouchers] = await Promise.all([
    AccountOpening.findOne({ DateStart: oldStartDate, DateEnd: oldEndDate }).lean(),
    ChartOfAccount.find().select("_id AccountCode").lean(),
    Voucher.aggregate([
      ...voucherInFyStages(oldStartDate, oldEndDate),
      { $unwind: "$VoucharData" },
      {
        $group: {
          _id: {
            Account: "$VoucharData.Account",
            Store: "$VoucharData.Store",
            StoreLower: "$VoucharData.store",
          },
          TotalDebit: { $sum: moneyConvert("$VoucharData.Debit") },
          TotalCredit: { $sum: moneyConvert("$VoucharData.Credit") },
        },
      },
    ]),
  ]);

  const accountById = new Map(
    (allAccounts || []).map((a) => [String(a._id), a]),
  );

  const oldAccountMapStoreWise = {};
  const oldAccountMapNormal = {};
  for (const item of asRows(oldAccountOpening?.AccountsData)) {
    if (isStoreWiseAccount(item.Account)) {
      const store = pickStoreId(item.store, item.Store);
      const key = `${item.Account}||${store}`;
      if (!oldAccountMapStoreWise[key]) {
        oldAccountMapStoreWise[key] = {
          Account: item.Account,
          Store: store,
          Debit: 0,
          Credit: 0,
        };
      }
      oldAccountMapStoreWise[key].Debit += num(item.Debit);
      oldAccountMapStoreWise[key].Credit += num(item.Credit);
    } else {
      const key = String(item.Account);
      if (!oldAccountMapNormal[key]) {
        oldAccountMapNormal[key] = { Account: item.Account, Debit: 0, Credit: 0 };
      }
      oldAccountMapNormal[key].Debit += num(item.Debit);
      oldAccountMapNormal[key].Credit += num(item.Credit);
    }
  }

  const mergedStoreWise = { ...oldAccountMapStoreWise };
  const mergedNormal = { ...oldAccountMapNormal };
  for (const v of accountVouchers) {
    const account = v._id.Account;
    const store = pickStoreId(v._id.StoreLower, v._id.Store);
    if (isStoreWiseAccount(account)) {
      const key = `${account}||${store}`;
      if (!mergedStoreWise[key]) {
        mergedStoreWise[key] = { Account: account, Store: store, Debit: 0, Credit: 0 };
      }
      mergedStoreWise[key].Debit += num(v.TotalDebit);
      mergedStoreWise[key].Credit += num(v.TotalCredit);
    } else {
      const key = String(account);
      if (!mergedNormal[key]) {
        mergedNormal[key] = { Account: account, Debit: 0, Credit: 0 };
      }
      mergedNormal[key].Debit += num(v.TotalDebit);
      mergedNormal[key].Credit += num(v.TotalCredit);
    }
  }

  const mapAccountRow = (item, storeWise) => {
    const net = num(item.Debit) - num(item.Credit);
    if (net === 0) return null;
    const accountDoc = accountById.get(String(item.Account));
    if (!accountDoc || !isBsCode(accountDoc.AccountCode)) return null;
    const dc = debitCreditFromNet(net);
    if (storeWise) {
      return {
        id: `${item.Account}||${item.Store}`,
        Account: item.Account,
        store: item.Store === "0" ? undefined : item.Store,
        Store: item.Store === "0" ? undefined : item.Store,
        ...dc,
      };
    }
    return { id: item.Account, Account: item.Account, ...dc };
  };

  let accountsData = [
    ...Object.values(mergedStoreWise)
      .map((item) => mapAccountRow(item, true))
      .filter(Boolean),
    ...Object.values(mergedNormal)
      .map((item) => mapAccountRow(item, false))
      .filter(Boolean),
  ];

  const creditorRows =
    Array.isArray(sundryCreditorAccountData) && sundryCreditorAccountData.length
      ? sundryCreditorAccountData
      : null;
  if (creditorRows && vendorAccountId) {
    accountsData = accountsData.filter(
      (a) => String(a.Account) !== String(vendorAccountId),
    );
    for (const row of creditorRows) {
      const store = pickStoreId(row.store, row.Store);
      const debit = num(row.Debit);
      const credit = num(row.Credit);
      if (debit === 0 && credit === 0) continue;
      accountsData.push({
        id: `${vendorAccountId}||${store}`,
        Account: vendorAccountId,
        store: store === "0" ? undefined : store,
        Store: store === "0" ? undefined : store,
        Debit: debit,
        Credit: credit,
      });
    }
  } else if (Array.isArray(vendorOpeningData) && vendorOpeningData.length && vendorAccountId) {
    accountsData = accountsData.filter(
      (a) => String(a.Account) !== String(vendorAccountId),
    );
    const vendorByStore = {};
    for (const row of vendorOpeningData) {
      const store = pickStoreId(row.store, row.Store);
      if (!vendorByStore[store]) {
        vendorByStore[store] = { Store: store, Debit: 0, Credit: 0 };
      }
      vendorByStore[store].Debit += num(row.Debit);
      vendorByStore[store].Credit += num(row.Credit);
    }
    for (const item of Object.values(vendorByStore)) {
      const net = num(item.Debit) - num(item.Credit);
      if (net === 0) continue;
      const dc = debitCreditFromNet(net);
      accountsData.push({
        id: `${vendorAccountId}||${item.Store}`,
        Account: vendorAccountId,
        store: item.Store === "0" ? undefined : item.Store,
        Store: item.Store === "0" ? undefined : item.Store,
        ...dc,
      });
    }
  }

  // Clients
  const [oldClientOpening, clientVouchers] = await Promise.all([
    ClientOpening.findOne({ DateStart: oldStartDate, DateEnd: oldEndDate }).lean(),
    Voucher.aggregate([
      ...voucherInFyStages(oldStartDate, oldEndDate),
      { $unwind: "$VoucharData" },
      {
        $match: {
          "VoucharData.Client": {
            $exists: true,
            $nin: [null, "", "0", "null", "undefined"],
          },
        },
      },
      {
        $addFields: {
          _normStore: storeWiseNorm,
          _normClient: {
            $trim: {
              input: { $toString: { $ifNull: ["$VoucharData.Client", ""] } },
            },
          },
        },
      },
      {
        $match: {
          _normClient: {
            $nin: ["", "0", "null", "undefined", "[object Object]"],
          },
        },
      },
      {
        $group: {
          _id: { Client: "$_normClient", Store: "$_normStore" },
          TotalDebit: { $sum: moneyConvert("$VoucharData.Debit") },
          TotalCredit: { $sum: moneyConvert("$VoucharData.Credit") },
        },
      },
    ]),
  ]);

  const oldClientMap = {};
  for (const item of asRows(oldClientOpening?.ClientData)) {
    const clientId = partyIdOf(item.Client);
    if (!isValidObjectId(clientId)) continue;
    const store = pickStoreId(item.store, item.Store);
    const key = `${clientId}||${store}`;
    if (!oldClientMap[key]) {
      oldClientMap[key] = { Client: clientId, Store: store, Debit: 0, Credit: 0 };
    }
    oldClientMap[key].Debit += num(item.Debit);
    oldClientMap[key].Credit += num(item.Credit);
  }
  const mergedClientMap = { ...oldClientMap };
  for (const v of clientVouchers) {
    const clientId = partyIdOf(v._id?.Client);
    if (!isValidObjectId(clientId)) continue;
    const store = pickStoreId(v._id.Store);
    const key = `${clientId}||${store}`;
    if (!mergedClientMap[key]) {
      mergedClientMap[key] = {
        Client: clientId,
        Store: store,
        Debit: 0,
        Credit: 0,
      };
    }
    mergedClientMap[key].Debit += num(v.TotalDebit);
    mergedClientMap[key].Credit += num(v.TotalCredit);
  }
  const clientData = [];
  for (const item of Object.values(mergedClientMap)) {
    const clientId = partyIdOf(item.Client);
    if (!isValidObjectId(clientId)) continue;
    const net = num(item.Debit) - num(item.Credit);
    if (net === 0) continue;
    const dc = debitCreditFromNet(net);
    const store = storeRefOrOmit(item.Store);
    clientData.push({
      Client: clientId,
      ...(store ? { store } : {}),
      ...dc,
    });
  }

  // Vendors
  let vendorData = [];
  if (Array.isArray(vendorOpeningData) && vendorOpeningData.length) {
    for (const row of vendorOpeningData) {
      const vendor = String(row.Vendor || "")
        .replace(/^Vendor\s*:\s*/i, "")
        .trim();
      if (!vendor) continue;
      const store = pickStoreId(row.store, row.Store);
      const debit = num(row.Debit);
      const credit = num(row.Credit);
      if (debit === 0 && credit === 0) continue;
      vendorData.push({
        id: `${vendor}||${store}`,
        Vendor: vendor,
        Store: store === "0" ? undefined : store,
        store: store === "0" ? undefined : store,
        Debit: debit,
        Credit: credit,
      });
    }
  } else {
    const [oldVendorOpening, vendorVouchers] = await Promise.all([
      VendorOpening.findOne({
        DateStart: oldStartDate,
        DateEnd: oldEndDate,
      }).lean(),
      Voucher.aggregate([
        ...voucherInFyStages(oldStartDate, oldEndDate),
        { $unwind: "$VoucharData" },
        {
          $match: {
            "VoucharData.Vendor": { $exists: true, $nin: [null, ""] },
          },
        },
        {
          $addFields: {
            _normStore: storeWiseNorm,
            _normVendor: {
              $replaceOne: {
                input: { $toString: { $ifNull: ["$VoucharData.Vendor", ""] } },
                find: "Vendor : ",
                replacement: "",
              },
            },
          },
        },
        {
          $group: {
            _id: { Vendor: "$_normVendor", Store: "$_normStore" },
            TotalDebit: { $sum: moneyConvert("$VoucharData.Debit") },
            TotalCredit: { $sum: moneyConvert("$VoucharData.Credit") },
          },
        },
      ]),
    ]);

    const oldVendorMap = {};
    for (const item of asRows(oldVendorOpening?.VendorData)) {
      const vendor = String(item.Vendor || "")
        .replace(/^Vendor\s*:\s*/i, "")
        .trim();
      if (!vendor) continue;
      const store = pickStoreId(item.store, item.Store);
      const key = `${vendor}||${store}`;
      if (!oldVendorMap[key]) {
        oldVendorMap[key] = { Vendor: vendor, Store: store, Debit: 0, Credit: 0 };
      }
      oldVendorMap[key].Debit += num(item.Debit);
      oldVendorMap[key].Credit += num(item.Credit);
    }
    const mergedVendorMap = { ...oldVendorMap };
    for (const v of vendorVouchers) {
      const vendor = String(v._id.Vendor || "")
        .replace(/^Vendor\s*:\s*/i, "")
        .trim();
      if (!vendor) continue;
      const store = pickStoreId(v._id.Store);
      const key = `${vendor}||${store}`;
      if (!mergedVendorMap[key]) {
        mergedVendorMap[key] = {
          Vendor: vendor,
          Store: store,
          Debit: 0,
          Credit: 0,
        };
      }
      mergedVendorMap[key].Debit += num(v.TotalDebit);
      mergedVendorMap[key].Credit += num(v.TotalCredit);
    }
    for (const item of Object.values(mergedVendorMap)) {
      const net = num(item.Debit) - num(item.Credit);
      if (net === 0) continue;
      const dc = debitCreditFromNet(net);
      vendorData.push({
        id: `${item.Vendor}||${item.Store}`,
        Vendor: item.Vendor,
        Store: item.Store === "0" ? undefined : item.Store,
        store: item.Store === "0" ? undefined : item.Store,
        ...dc,
      });
    }
  }

  // Transporters
  const [oldTransporterOpening, transporterVouchers] = await Promise.all([
    TransporterOpening.findOne({
      DateStart: oldStartDate,
      DateEnd: oldEndDate,
    }).lean(),
    Voucher.aggregate([
      ...voucherInFyStages(oldStartDate, oldEndDate),
      { $unwind: "$VoucharData" },
      {
        $match: {
          "VoucharData.Transporter": { $exists: true, $nin: [null, ""] },
        },
      },
      {
        $group: {
          _id: { Transporter: "$VoucharData.Transporter" },
          TotalDebit: { $sum: moneyConvert("$VoucharData.Debit") },
          TotalCredit: { $sum: moneyConvert("$VoucharData.Credit") },
        },
      },
    ]),
  ]);

  const oldTransporterMap = {};
  for (const item of asRows(oldTransporterOpening?.TransporterData)) {
    const transporterId = partyIdOf(item.Transporter);
    if (!transporterId) continue;
    const key = transporterId;
    if (!oldTransporterMap[key]) {
      oldTransporterMap[key] = {
        Transporter: transporterId,
        Debit: 0,
        Credit: 0,
      };
    }
    oldTransporterMap[key].Debit += num(item.Debit);
    oldTransporterMap[key].Credit += num(item.Credit);
  }
  const mergedTransporterMap = { ...oldTransporterMap };
  for (const v of transporterVouchers) {
    const transporterId = partyIdOf(v._id?.Transporter);
    if (!transporterId) continue;
    const key = transporterId;
    if (!mergedTransporterMap[key]) {
      mergedTransporterMap[key] = {
        Transporter: transporterId,
        Debit: 0,
        Credit: 0,
      };
    }
    mergedTransporterMap[key].Debit += num(v.TotalDebit);
    mergedTransporterMap[key].Credit += num(v.TotalCredit);
  }
  const transporterData = [];
  for (const item of Object.values(mergedTransporterMap)) {
    const transporterId = partyIdOf(item.Transporter);
    if (!transporterId) continue;
    const net = num(item.Debit) - num(item.Credit);
    if (net === 0) continue;
    const dc = debitCreditFromNet(net);
    transporterData.push({
      id: transporterId,
      Transporter: transporterId,
      ...dc,
    });
  }

  const [accountsWithLoc, clientsWithLoc, vendorsWithLoc] = await Promise.all([
    enrichRowsWithLocation(accountsData),
    enrichRowsWithLocation(clientData),
    enrichRowsWithLocation(vendorData, ["Store", "store"]),
  ]);

  return {
    accountsData: accountsWithLoc,
    clientData: clientsWithLoc,
    vendorData: vendorsWithLoc,
    transporterData,
  };
};

export const writeNewYearOpenings = async ({
  newStartDate,
  newEndDate,
  accountsData,
  clientData,
  vendorData,
  transporterData,
  userId,
  session = null,
}) => {
  const opts = session ? { session } : {};

  await AccountOpening.deleteMany(
    { DateStart: newStartDate, DateEnd: newEndDate },
    opts,
  );
  await AccountOpening.create(
    [
      {
        DateStart: newStartDate,
        DateEnd: newEndDate,
        AccountsData: accountsData,
        Status: "Open",
        createdBy: userId,
      },
    ],
    opts,
  );

  await ClientOpening.deleteMany(
    { DateStart: newStartDate, DateEnd: newEndDate },
    opts,
  );
  await ClientOpening.create(
    [
      {
        DateStart: newStartDate,
        DateEnd: newEndDate,
        ClientData: clientData,
        Status: "Open",
        createdBy: userId,
      },
    ],
    opts,
  );

  await VendorOpening.deleteMany(
    { DateStart: newStartDate, DateEnd: newEndDate },
    opts,
  );
  await VendorOpening.create(
    [
      {
        DateStart: newStartDate,
        DateEnd: newEndDate,
        VendorData: vendorData,
        Status: "Open",
        createdBy: userId,
      },
    ],
    opts,
  );

  await TransporterOpening.deleteMany(
    { DateStart: newStartDate, DateEnd: newEndDate },
    opts,
  );
  await TransporterOpening.create(
    [
      {
        DateStart: newStartDate,
        DateEnd: newEndDate,
        TransporterData: transporterData,
        Status: "Open",
        createdBy: userId,
      },
    ],
    opts,
  );

  return {
    accountsCreated: accountsData.length,
    clientsCreated: clientData.length,
    vendorsCreated: vendorData.length,
    transportersCreated: transporterData.length,
  };
};
