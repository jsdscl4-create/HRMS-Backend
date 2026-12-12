import mongoose from "mongoose";
import { notDeleted } from "../../../utils/notDeleted.js";
import { objectIdIn, toObjectId, toObjectIds } from "../../../utils/objectId.js";
import StockModal from "../../../model/stock.model.js";
import { findStockByProductOrName } from "../../../utils/stock.js";
import UserModel from "../../../model/user.model.js";
import Voucher from "../../../model/voucher.model.js";
import { Sku } from "../../setups/productSetup/sku/sku.model.js";
import { InventoryTransferOut } from "./transferOut.model.js";

const withDetails = (query) =>
  query
    .populate("LocationFrom", "code LocationName")
    .populate("StoreFrom", "code StoreName")
    .populate("LocationTo", "code LocationName")
    .populate("StoreTo", "code StoreName")
    .populate("Account", "AccountCode AccountName Stage Type")
    .populate("salesInvoice", "SalesInvoice SalesFlowRef PostStatus")
    .populate(
      "TransferData.product",
      "code ProductName mastercode BoxinCarton PcsinBox TPPurchase OpeningRate",
    )
    .populate("createdBy", "firstname lastname username");

export class TransferOutRepository {
  async create(data, userId, session) {
    const [created] = await InventoryTransferOut.create(
      [{ ...data, createdBy: userId }],
      { session },
    );
    return created;
  }

  async createMany(docs, session) {
    return await InventoryTransferOut.create(docs, { session, ordered: true });
  }

  async findById(_id, session) {
    return await InventoryTransferOut.findById(_id).session(session ?? null);
  }

  async updateById(_id, data, session) {
    return await InventoryTransferOut.findByIdAndUpdate(_id, data, {
      new: true,
      session,
    });
  }

  async findLastTransferCode(session) {
    const last = await InventoryTransferOut.findOne({}, { TransferCode: 1 })
      .sort({ _id: -1 })
      .session(session ?? null)
      .lean();
    return last?.TransferCode;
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
    return await withDetails(InventoryTransferOut.findById(_id)).lean();
  }

  async findDetailedByIds(ids) {
    return await withDetails(
      InventoryTransferOut.find({
        _id: objectIdIn(ids) ?? undefined,
      }).sort({ createdAt: -1 }),
    ).lean();
  }

  async findAll() {
    return await withDetails(
      InventoryTransferOut.find({}).sort({ createdAt: -1 }),
    ).lean();
  }

  async findProductsByIds(ids) {
    return await Sku.find({
      _id: objectIdIn(ids) ?? undefined,
      ...notDeleted,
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
    // Native $set — repairs legacy rows where Product was missing / invalid.
    const options = { returnDocument: "after" };
    if (session) options.session = session;
    return await StockModal.collection.findOneAndUpdate(
      { _id: toObjectId(_id) || _id },
      { $set: data },
      options,
    );
  }

  async deleteById(_id, session) {
    return await InventoryTransferOut.findByIdAndDelete(_id).session(
      session ?? null,
    );
  }
}
