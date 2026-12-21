import mongoose from "mongoose";
import { notDeleted } from "../../../utils/notDeleted.js";
import { objectIdIn, toObjectId, toObjectIds } from "../../../utils/objectId.js";
import StockModal from "../../../model/stock.model.js";
import DamageProduct from "../../../model/damageProduct.model.js";
import { findStockByProductOrName } from "../../../utils/stock.js";
import UserModel from "../../../model/user.model.js";
import { REFS } from "../../../model/user.model.js";
import Voucher from "../../../model/voucher.model.js";
import { Customer } from "../../setups/customerSetups/customer/customer.model.js";
import { OrderBooker } from "../../setups/customerSetups/orderBooker/orderBooker.model.js";
import { Distributor } from "../../setups/distributorSetups/distributor/distributor.model.js";
import { Sku } from "../../setups/productSetup/sku/sku.model.js";
import { findMaxNumericCode } from "../../../utils/findMaxCode.js";
import { SalesInvoiceReturn } from "./saleInvoiceReturn.model.js";

const PRODUCT_POPULATE =
  "code ProductName mastercode BoxinCarton PcsinBox TPSale TPPurchase OpeningRate SaleTaxPercent SaleTaxBy RetailPrice";

const withDetails = (query) =>
  query
    .populate("OrderBooker", "MasterCode OrderBookerName OrderBookerCode")
    .populate("Store", "code StoreName")
    .populate("Location", "code LocationName")
    .populate("SalesData.product", PRODUCT_POPULATE)
    .populate("SalesReturnData.product", PRODUCT_POPULATE)
    .populate("createdBy", "firstname lastname username");

/** Legacy rows use SalesReturnData; API/UI expect SalesData. */
const normalizeSalesLines = (docs) => {
  const list = Array.isArray(docs) ? docs : docs ? [docs] : [];
  list.forEach((doc) => {
    if (!doc) return;
    const hasSalesData =
      Array.isArray(doc.SalesData) && doc.SalesData.length > 0;
    if (hasSalesData) return;
    if (Array.isArray(doc.SalesReturnData) && doc.SalesReturnData.length > 0) {
      doc.SalesData = doc.SalesReturnData;
    }
  });
  return Array.isArray(docs) ? list : list[0];
};

const clientIdOf = (value) => {
  if (value == null || value === "") return "";
  if (typeof value === "object") {
    if (value.$oid) return String(value.$oid);
    if (value._id != null && value._id !== value) return clientIdOf(value._id);
    if (typeof value.toHexString === "function") return value.toHexString();
  }
  const text = String(value).trim();
  return text === "[object Object]" ? "" : text;
};

/** True only when a display name is already present — code alone is not enough. */
const hasPartyName = (party) =>
  Boolean(
    party &&
      typeof party === "object" &&
      (party.DistrbutorName ||
        party.CutomerName ||
        party.CustomerName ||
        party.CustomorName || // legacy typo in cutomers collection
        party.ShopOwner),
  );

const partyCodeOf = (party) => {
  if (party == null) return "";
  if (typeof party === "object") {
    return String(
      party.code || party.DistrbutorSystemCode || party.SalesFlowRef || "",
    ).trim();
  }
  return String(party).trim();
};

/** Attach Customer or Distributor doc onto Client (for display; ignore softDelete). */
const hydrateClients = async (docs) => {
  const list = Array.isArray(docs) ? docs : docs ? [docs] : [];
  const rawKeys = [
    ...new Set(list.map((doc) => clientIdOf(doc?.Client)).filter(Boolean)),
  ];
  if (!rawKeys.length) return docs;

  const objectIds = toObjectIds(rawKeys);
  const idFilter = objectIdIn(objectIds);
  // Legacy rows may store outlet/customer code instead of ObjectId.
  const codeKeys = rawKeys.filter((key) => !toObjectId(key));
  const codeFilter = codeKeys.length
    ? { $in: codeKeys }
    : null;

  // No softDelete filter: view must still show party name for old / soft-deleted rows.
  const customerQuery = {
    $or: [
      ...(idFilter ? [{ _id: idFilter }] : []),
      ...(codeFilter
        ? [{ code: codeFilter }, { SalesFlowRef: codeFilter }]
        : []),
    ],
  };
  const distributorQuery = {
    $or: [
      ...(idFilter ? [{ _id: idFilter }] : []),
      ...(codeFilter
        ? [
            { DistrbutorSystemCode: codeFilter },
            { DistrbutorName: codeFilter },
          ]
        : []),
    ],
  };

  if (!customerQuery.$or.length && !distributorQuery.$or.length) return docs;

  const [customers, distributors] = await Promise.all([
    customerQuery.$or.length
      ? Customer.find(customerQuery)
          .select(
            "code CutomerName CustomerName CustomorName ShopOwner SalesFlowRef",
          )
          .lean()
      : Promise.resolve([]),
    distributorQuery.$or.length
      ? Distributor.find(distributorQuery)
          .select("DistrbutorSystemCode DistrbutorName City")
          .lean()
      : Promise.resolve([]),
  ]);

  const customerById = new Map();
  const customerByCode = new Map();
  customers.forEach((row) => {
    const key = String(row._id).toLowerCase();
    customerById.set(key, row);
    const code = String(row.code || "").trim().toLowerCase();
    const salesFlowRef = String(row.SalesFlowRef || "").trim().toLowerCase();
    if (code) customerByCode.set(code, row);
    if (salesFlowRef) customerByCode.set(salesFlowRef, row);
  });
  const distributorById = new Map();
  const distributorByCode = new Map();
  distributors.forEach((row) => {
    const key = String(row._id).toLowerCase();
    distributorById.set(key, row);
    const code = String(row.DistrbutorSystemCode || "").trim().toLowerCase();
    if (code) distributorByCode.set(code, row);
  });

  const resolveParty = (raw, preferDistributor) => {
    const id = String(raw || "").trim().toLowerCase();
    if (!id) return null;
    if (preferDistributor) {
      return (
        distributorById.get(id) ||
        distributorByCode.get(id) ||
        customerById.get(id) ||
        customerByCode.get(id) ||
        null
      );
    }
    return (
      customerById.get(id) ||
      customerByCode.get(id) ||
      distributorById.get(id) ||
      distributorByCode.get(id) ||
      null
    );
  };

  list.forEach((doc) => {
    if (hasPartyName(doc?.Client)) return;
    const raw = clientIdOf(doc?.Client) || partyCodeOf(doc?.Client);
    if (!raw) return;

    const preferDistributor =
      doc?.isDistributor === true ||
      doc?.isDistributor === "true" ||
      doc?.ClientModel === REFS.distributor;

    const party = resolveParty(raw, preferDistributor);
    if (party) doc.Client = party;
  });

  return Array.isArray(docs) ? list : list[0];
};

export class SalesInvoiceReturnRepository {
  async create(data, userId, session) {
    const [created] = await SalesInvoiceReturn.create(
      [{ ...data, createdBy: userId }],
      { session },
    );
    return created;
  }

  async createMany(docs, session) {
    return await SalesInvoiceReturn.create(docs, { session, ordered: true });
  }

  async findById(_id, session) {
    const doc = await SalesInvoiceReturn.findById(_id).session(
      session ?? null,
    );
    if (
      doc &&
      !(Array.isArray(doc.SalesData) && doc.SalesData.length) &&
      Array.isArray(doc.SalesReturnData) &&
      doc.SalesReturnData.length
    ) {
      doc.SalesData = doc.SalesReturnData;
    }
    return doc;
  }

  async updateById(_id, data, session) {
    return await SalesInvoiceReturn.findByIdAndUpdate(_id, data, {
      returnDocument: 'after',
      session,
    });
  }

  async findLastSalesReturnNumber(session) {
    return findMaxNumericCode(SalesInvoiceReturn, "SalesReturnNumber", {
      session,
    });
  }

  async findCustomerById(_id) {
    return await Customer.findOne({ _id, ...notDeleted })
      .select("code CutomerName AdvanceTaxApply Filler")
      .lean();
  }

  async findDistributorById(_id) {
    return await Distributor.findById(_id)
      .select("DistrbutorSystemCode DistrbutorName")
      .lean();
  }

  /**
   * Resolve Client as Customer or Distributor.
   * When isDistributor is true/false, only that collection is checked.
   * When omitted, customer is tried first, then distributor.
   */
  async findClientById(_id, isDistributor) {
    if (isDistributor === true) {
      const distributor = await this.findDistributorById(_id);
      if (distributor) {
        return {
          client: distributor,
          ClientModel: REFS.distributor,
          isDistributor: true,
        };
      }
      return null;
    }
    if (isDistributor === false) {
      const customer = await this.findCustomerById(_id);
      if (customer) {
        return {
          client: customer,
          ClientModel: REFS.customer,
          isDistributor: false,
        };
      }
      return null;
    }
    const customer = await this.findCustomerById(_id);
    if (customer) {
      return {
        client: customer,
        ClientModel: REFS.customer,
        isDistributor: false,
      };
    }
    const distributor = await this.findDistributorById(_id);
    if (distributor) {
      return {
        client: distributor,
        ClientModel: REFS.distributor,
        isDistributor: true,
      };
    }
    return null;
  }

  async findCustomersByIds(ids) {
    return await Customer.find({
      _id: objectIdIn(ids) ?? undefined,
      ...notDeleted,
    })
      .select("code CutomerName")
      .lean();
  }

  async findDistributorsByIds(ids) {
    if (!ids.length) return [];
    return await Distributor.find({
      _id: objectIdIn(ids) ?? undefined,
    })
      .select("DistrbutorSystemCode DistrbutorName")
      .lean();
  }

  /** Every id must exist as customer or distributor */
  async findClientsByIds(ids) {
    const unique = [...new Set(ids.map(String).filter(Boolean))];
    if (!unique.length) return [];
    const [customers, distributors] = await Promise.all([
      this.findCustomersByIds(unique),
      this.findDistributorsByIds(unique),
    ]);
    const found = new Set([
      ...customers.map((c) => String(c._id)),
      ...distributors.map((d) => String(d._id)),
    ]);
    return unique.filter((id) => found.has(id));
  }

  async findOrderBookerById(_id) {
    return await OrderBooker.findOne({ _id, ...notDeleted })
      .select("MasterCode OrderBookerName")
      .lean();
  }

  async findUserCloseMonths(userId) {
    const user = await UserModel.findById(userId)
      .select("userCloseMonth")
      .lean();
    return user?.userCloseMonth || [];
  }

  async createVoucher(data, session) {
    const [created] = await Voucher.create([data], { session });
    return created;
  }

  async deleteVoucherByNumber(VoucherNumber, session) {
    return await Voucher.findOneAndDelete({ VoucherNumber }).session(
      session ?? null,
    );
  }

  async findBySalesReturnNumber(returnNumber) {
    const code = String(returnNumber ?? "").trim();
    if (!code) return null;
    return await SalesInvoiceReturn.findOne({ SalesReturnNumber: code }).lean();
  }

  async findDetailedById(_id) {
    const doc = await withDetails(SalesInvoiceReturn.findById(_id)).lean();
    return hydrateClients(normalizeSalesLines(doc));
  }

  async findDetailedByIds(ids) {
    const docs = await withDetails(
      SalesInvoiceReturn.find({
        _id: objectIdIn(ids) ?? undefined,
      }).sort({ createdAt: -1 }),
    ).lean();
    return hydrateClients(normalizeSalesLines(docs));
  }

  async findAll() {
    const docs = await withDetails(
      SalesInvoiceReturn.find({}).sort({ createdAt: -1 }),
    ).lean();
    return hydrateClients(normalizeSalesLines(docs));
  }

  async findProductsByIds(ids) {
    return await Sku.find({
      _id: objectIdIn(ids) ?? undefined,
      ...notDeleted,
    })
      .select(
        "ProductName TPSale TPPurchase OpeningRate BoxinCarton PcsinBox SaleTaxPercent SaleTaxBy RetailPrice",
      )
      .lean();
  }

  async findStock(filter, session) {
    return findStockByProductOrName(StockModal, filter, session);
  }

  async createStock(data, session) {
    const [created] = await StockModal.create([data], { session });
    return created;
  }

  async updateStockById(_id, data, session) {
    return await StockModal.findByIdAndUpdate(_id, data, {
      returnDocument: 'after',
      session,
    });
  }

  async findDamage(filter, session) {
    return await DamageProduct.findOne(filter).session(session ?? null);
  }

  async createDamage(data, session) {
    const [created] = await DamageProduct.create([data], { session });
    return created;
  }

  async updateDamageById(_id, data, session) {
    return await DamageProduct.findByIdAndUpdate(_id, data, {
      returnDocument: 'after',
      session,
    });
  }

  async deleteDamageById(_id, session) {
    return await DamageProduct.findByIdAndDelete(_id, { session });
  }

  async deleteById(_id, session) {
    return await SalesInvoiceReturn.findByIdAndDelete(_id).session(
      session ?? null,
    );
  }
}
