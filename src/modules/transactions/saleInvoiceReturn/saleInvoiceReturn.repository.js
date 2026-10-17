import mongoose from "mongoose";
import StockModal from "../../../model/stock.model.js";
import UserModel from "../../../model/user.model.js";
import Voucher from "../../../model/voucher.model.js";
import { Customer } from "../../setups/customerSetups/customer/customer.model.js";
import { OrderBooker } from "../../setups/customerSetups/orderBooker/orderBooker.model.js";
import { Sku } from "../../setups/productSetup/sku/sku.model.js";
import { SalesInvoiceReturn } from "./saleInvoiceReturn.model.js";

const withDetails = (query) =>
  query
    .populate("Client", "code CutomerName ShopOwner")
    .populate("OrderBooker", "MasterCode OrderBookerName OrderBookerCode")
    .populate("Store", "code StoreName")
    .populate("Location", "code LocationName")
    .populate(
      "SalesData.product",
      "code ProductName mastercode BoxinCarton PcsinBox TPPurchase OpeningRate",
    )
    .populate("createdBy", "firstname");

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

  async findCustomersByIds(ids) {
    return await Customer.find({
      _id: mongoose.trusted({ $in: ids }),
      softDelete: false,
    })
      .select("code CutomerName")
      .lean();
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
    return await withDetails(SalesInvoiceReturn.findById(_id)).lean();
  }

  async findDetailedByIds(ids) {
    return await withDetails(
      SalesInvoiceReturn.find({
        _id: mongoose.trusted({ $in: ids }),
      }).sort({ createdAt: -1 }),
    ).lean();
  }

  async findAll() {
    return await withDetails(
      SalesInvoiceReturn.find({}).sort({ createdAt: -1 }),
    ).lean();
  }

  async findProductsByIds(ids) {
    return await Sku.find({
      _id: mongoose.trusted({ $in: ids }),
      softDelete: false,
    })
      .select("ProductName TPPurchase OpeningRate BoxinCarton PcsinBox")
      .lean();
  }

  async findStock(filter, session) {
    return await StockModal.findOne(filter).session(session ?? null);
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
