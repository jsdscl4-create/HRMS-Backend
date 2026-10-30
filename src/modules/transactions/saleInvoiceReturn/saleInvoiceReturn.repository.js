import mongoose from "mongoose";
import { objectIdIn, toObjectId, toObjectIds } from "../../../utils/objectId.js";
import StockModal from "../../../model/stock.model.js";
import { findStockByProductOrName } from "../../../utils/stock.js";
import UserModel from "../../../model/user.model.js";
import { REFS } from "../../../model/user.model.js";
import Voucher from "../../../model/voucher.model.js";
import { Customer } from "../../setups/customerSetups/customer/customer.model.js";
import { OrderBooker } from "../../setups/customerSetups/orderBooker/orderBooker.model.js";
import { Distributor } from "../../setups/distributorSetups/distributor/distributor.model.js";
import { Sku } from "../../setups/productSetup/sku/sku.model.js";
import { SalesInvoiceReturn } from "./saleInvoiceReturn.model.js";

const withDetails = (query) =>
  query
    .populate("OrderBooker", "MasterCode OrderBookerName OrderBookerCode")
    .populate("Store", "code StoreName")
    .populate("Location", "code LocationName")
    .populate(
      "SalesData.product",
      "code ProductName mastercode BoxinCarton PcsinBox TPPurchase OpeningRate",
    )
    .populate("createdBy", "firstname");

const clientIdOf = (value) => {
  if (!value) return "";
  if (typeof value === "object" && value._id != null) return String(value._id);
  return String(value);
};

/** Attach Customer or Distributor doc onto Client */
const hydrateClients = async (docs) => {
  const list = Array.isArray(docs) ? docs : docs ? [docs] : [];
  const ids = [
    ...new Set(list.map((doc) => clientIdOf(doc?.Client)).filter(Boolean)),
  ];
  if (!ids.length) return docs;

  const objectIds = toObjectIds(ids);
  if (!objectIds.length) return docs;
  const [customers, distributors] = await Promise.all([
    Customer.find({
      _id: objectIdIn(objectIds) ?? undefined,
      softDelete: false,
    })
      .select("code CutomerName ShopOwner")
      .lean(),
    Distributor.find({ _id: objectIdIn(objectIds) ?? undefined })
      .select("DistrbutorSystemCode DistrbutorName City")
      .lean(),
  ]);

  const map = new Map();
  customers.forEach((row) => map.set(String(row._id), row));
  distributors.forEach((row) => map.set(String(row._id), row));

  list.forEach((doc) => {
    const id = clientIdOf(doc?.Client);
    if (id && map.has(id)) doc.Client = map.get(id);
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
    return await SalesInvoiceReturn.findById(_id).session(session ?? null);
  }

  async updateById(_id, data, session) {
    return await SalesInvoiceReturn.findByIdAndUpdate(_id, data, {
      new: true,
      session,
    });
  }

  async findLastSalesReturnNumber(session) {
    const last = await SalesInvoiceReturn.findOne({}, { SalesReturnNumber: 1 })
      .sort({ _id: -1 })
      .session(session ?? null)
      .lean();
    return last?.SalesReturnNumber;
  }

  async findCustomerById(_id) {
    return await Customer.findOne({ _id, softDelete: false })
      .select("code CutomerName")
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
      softDelete: false,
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
    return await OrderBooker.findOne({ _id, softDelete: false })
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

  async findDetailedById(_id) {
    const doc = await withDetails(SalesInvoiceReturn.findById(_id)).lean();
    return hydrateClients(doc);
  }

  async findDetailedByIds(ids) {
    const docs = await withDetails(
      SalesInvoiceReturn.find({
        _id: objectIdIn(ids) ?? undefined,
      }).sort({ createdAt: -1 }),
    ).lean();
    return hydrateClients(docs);
  }

  async findAll() {
    const docs = await withDetails(
      SalesInvoiceReturn.find({}).sort({ createdAt: -1 }),
    ).lean();
    return hydrateClients(docs);
  }

  async findProductsByIds(ids) {
    return await Sku.find({
      _id: objectIdIn(ids) ?? undefined,
      softDelete: false,
    })
      .select("ProductName TPPurchase OpeningRate BoxinCarton PcsinBox")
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
      new: true,
      session,
    });
  }

  async deleteById(_id, session) {
    return await SalesInvoiceReturn.findByIdAndDelete(_id).session(
      session ?? null,
    );
  }
}
