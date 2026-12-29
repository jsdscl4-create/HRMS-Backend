import { Voucher } from "../../../../model/voucher.model.js";
import { oidList } from "../../../../utils/reportLookups.js";
import { DistrbutorInvoice } from "../../../distributor/saleInvoice/saleInvoice.model.js";
import { Customer } from "../../../setups/customerSetups/customer/customer.model.js";
import { Distributor } from "../../../setups/distributorSetups/distributor/distributor.model.js";
import { ClientOpening } from "../../../setups/openings/clientOpening/clientOpening.model.js";
import { Store } from "../../../setups/userSetups/store/store.model.js";
import { SalesInvoice } from "../../../transactions/saleInvoice/salesInvoice.model.js";
import { voucherDateRange } from "../clientLedger/clientLedger.repository.js";
import { voucherAmountExpr } from "../../../../utils/voucherAmount.js";

const AGG = { allowDiskUse: true };

const text = (value) => String(value ?? "").trim();

export const toMatchIds = (ids = []) => oidList(ids);

export const dayBefore = (dateStr) => {
  const [y, m, d] = String(dateStr).split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  date.setUTCDate(date.getUTCDate() - 1);
  const yy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(date.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
};

export const ledgerAmount = (path) => voucherAmountExpr({
      $replaceAll: {
        input: { $toString: { $ifNull: [path, "0"] } },
        find: ",",
        replacement: "",
      },
    });

const voucherDateKey = {
  $substrBytes: [{ $toString: { $ifNull: ["$VoucherDate", ""] } }, 0, 10],
};

const partyProjectionCustomer = {
  CutomerName: 1,
  code: 1,
  SalesFlowRef: 1,
};

const partyProjectionDistributor = {
  DistrbutorName: 1,
  OldCode: 1,
  DistrbutorSystemCode: 1,
};

const asCustomerShape = (doc) => ({
  _id: doc._id,
  CutomerName: text(doc.CutomerName) || text(doc.DistrbutorName) || "Unknown",
  code:
    text(doc.code) ||
    text(doc.SalesFlowRef) ||
    text(doc.OldCode) ||
    text(doc.DistrbutorSystemCode),
  SalesFlowRef: text(doc.SalesFlowRef) || text(doc.OldCode) || "",
});

const sameStoreId = (value, storeId) => {
  const left = text(value?._id ?? value);
  const right = text(storeId);
  return Boolean(left && right && left === right);
};

let indexesReady = false;

export class StoreWiseClientLedgerRepository {
  async ensureIndexes() {
    if (indexesReady) return;
    try {
      await Promise.all([
        Customer.collection.createIndex({ Store: 1 }),
        Distributor.collection.createIndex({ Store: 1 }),
        SalesInvoice.collection.createIndex({ Store: 1, Client: 1 }),
        DistrbutorInvoice.collection.createIndex({ Store: 1, Distrbutor: 1 }),
        Voucher.collection.createIndex({
          VoucherDate: 1,
          "VoucharData.Client": 1,
        }),
        ClientOpening.collection.createIndex({ DateStart: 1, DateEnd: 1 }),
      ]);
    } catch {
      /* race ok */
    }
    indexesReady = true;
  }

  async findStore(storeId) {
    const ids = toMatchIds([storeId]);
    if (!ids.length) return null;
    return Store.collection.findOne(
      { _id: { $in: ids }, softDelete: { $ne: true } },
      { projection: { StoreName: 1, code: 1 } },
    );
  }

  async findOpeningForStart(startDate) {
    const day = String(startDate);
    const covering = await ClientOpening.collection.findOne(
      {
        softDelete: { $ne: true },
        DateStart: { $lte: day },
        DateEnd: { $gte: day },
      },
      {
        sort: { DateStart: -1 },
        projection: { DateStart: 1, DateEnd: 1, ClientData: 1 },
      },
    );
    if (covering) return covering;
    return ClientOpening.collection.findOne(
      {
        softDelete: { $ne: true },
        DateStart: { $lte: day },
      },
      {
        sort: { DateStart: -1 },
        projection: { DateStart: 1, DateEnd: 1, ClientData: 1 },
      },
    );
  }

  /** Client ids from opening lines tagged with this store. */
  openingClientIdsForStore(openingDoc, storeId) {
    const ids = [];
    for (const row of openingDoc?.ClientData || []) {
      if (!sameStoreId(row?.store, storeId)) continue;
      const clientId = text(row?.Client?._id ?? row?.Client);
      if (clientId) ids.push(clientId);
    }
    return ids;
  }

  /**
   * Parties for a store:
   * - Customer / Distributor master Store
   * - Distinct clients on sales / distributor invoices for the store
   * - Clients on client-opening lines for the store
   */
  async findCustomersByStore(storeId, openingDoc = null) {
    const storeIds = toMatchIds([storeId]);
    if (!storeIds.length) return [];

    const masterFilter = {
      Store: { $in: storeIds },
      softDelete: { $ne: true },
    };

    const [masterCustomers, masterDistributors, salesClients, distClients] =
      await Promise.all([
        Customer.collection
          .find(masterFilter, { projection: partyProjectionCustomer })
          .toArray(),
        Distributor.collection
          .find(masterFilter, { projection: partyProjectionDistributor })
          .toArray(),
        SalesInvoice.collection.distinct("Client", {
          Store: { $in: storeIds },
          softDelete: { $ne: true },
        }),
        DistrbutorInvoice.collection.distinct("Distrbutor", {
          Store: { $in: storeIds },
          softDelete: { $ne: true },
        }),
      ]);

    const openingClientIds = this.openingClientIdsForStore(openingDoc, storeId);

    const known = new Set([
      ...masterCustomers.map((d) => String(d._id)),
      ...masterDistributors.map((d) => String(d._id)),
    ]);
    const needLookup = [
      ...new Set(
        [...salesClients, ...distClients, ...openingClientIds]
          .map((id) => text(id))
          .filter((id) => id && !known.has(id)),
      ),
    ];
    const needOid = toMatchIds(needLookup);

    let invoiceCustomers = [];
    let invoiceDistributors = [];
    if (needOid.length) {
      [invoiceCustomers, invoiceDistributors] = await Promise.all([
        Customer.collection
          .find(
            { _id: { $in: needOid }, softDelete: { $ne: true } },
            { projection: partyProjectionCustomer },
          )
          .toArray(),
        Distributor.collection
          .find(
            { _id: { $in: needOid }, softDelete: { $ne: true } },
            { projection: partyProjectionDistributor },
          )
          .toArray(),
      ]);
    }

    const byId = new Map();
    for (const doc of [
      ...masterCustomers,
      ...invoiceCustomers,
      ...masterDistributors,
      ...invoiceDistributors,
    ]) {
      byId.set(String(doc._id), asCustomerShape(doc));
    }

    return [...byId.values()].sort((a, b) =>
      String(a.CutomerName || "").localeCompare(String(b.CutomerName || "")),
    );
  }

  async #mapChunks(clientMatchIds, runChunk, chunkSize = 250) {
    const chunks = [];
    for (let i = 0; i < clientMatchIds.length; i += chunkSize) {
      chunks.push(clientMatchIds.slice(i, i + chunkSize));
    }
    const parts = await Promise.all(chunks.map(runChunk));
    return parts.flat();
  }

  async sumDebitCreditByClient({ from, to, clientMatchIds }) {
    if (!clientMatchIds.length || !from || !to || from > to) return [];
    const dateMatch = voucherDateRange(from, to);
    return this.#mapChunks(clientMatchIds, (ids) =>
      Voucher.collection
        .aggregate(
          [
            {
              $match: {
                softDelete: { $ne: true },
                ...dateMatch,
                "VoucharData.Client": { $in: ids },
              },
            },
            { $unwind: "$VoucharData" },
            { $match: { "VoucharData.Client": { $in: ids } } },
            {
              $group: {
                _id: { $toString: "$VoucharData.Client" },
                debit: { $sum: ledgerAmount("$VoucharData.Debit") },
                credit: { $sum: ledgerAmount("$VoucharData.Credit") },
              },
            },
          ],
          AGG,
        )
        .toArray(),
    );
  }

  async sumBeforeByClient({ yearStart, before, clientMatchIds }) {
    return this.sumDebitCreditByClient({
      from: yearStart,
      to: before,
      clientMatchIds,
    });
  }

  async sumPeriodByClient({ startDate, endDate, clientMatchIds }) {
    return this.sumDebitCreditByClient({
      from: startDate,
      to: endDate,
      clientMatchIds,
    });
  }

  async findPeriodLines({ startDate, endDate, clientMatchIds }) {
    if (!clientMatchIds.length || !startDate || !endDate) return [];
    const dateMatch = voucherDateRange(startDate, endDate);
    return this.#mapChunks(clientMatchIds, (ids) =>
      Voucher.collection
        .aggregate(
          [
            {
              $match: {
                softDelete: { $ne: true },
                ...dateMatch,
                "VoucharData.Client": { $in: ids },
              },
            },
            { $unwind: "$VoucharData" },
            { $match: { "VoucharData.Client": { $in: ids } } },
            {
              $project: {
                _id: 0,
                client: { $toString: "$VoucharData.Client" },
                date: voucherDateKey,
                voucherNo: "$VoucherNumber",
                ref: {
                  $ifNull: ["$VoucharData.ClientRef2", "$VoucharData.Ref"],
                },
                narration: { $ifNull: ["$VoucharData.Narration", ""] },
                debit: ledgerAmount("$VoucharData.Debit"),
                credit: ledgerAmount("$VoucharData.Credit"),
                status: 1,
              },
            },
            { $sort: { client: 1, date: 1, voucherNo: 1 } },
          ],
          AGG,
        )
        .toArray(),
    );
  }
}

export const textOf = text;
export { sameStoreId };
