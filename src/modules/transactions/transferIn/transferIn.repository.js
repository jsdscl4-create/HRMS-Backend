import mongoose from "mongoose";
import { notDeleted } from "../../../utils/notDeleted.js";
import { objectIdIn, toObjectId, toObjectIds } from "../../../utils/objectId.js";
import StockModal from "../../../model/stock.model.js";
import { findStockByProductOrName } from "../../../utils/stock.js";
import UserModel from "../../../model/user.model.js";
import Voucher from "../../../model/voucher.model.js";
import { Sku } from "../../setups/productSetup/sku/sku.model.js";
import { InventoryTransferIn } from "./transferIn.model.js";

const withDetails = (query) =>
  query
    .populate("LocationFrom", "code LocationName")
    .populate("StoreFrom", "code StoreName")
    .populate("LocationTo", "code LocationName")
    .populate("StoreTo", "code StoreName")
    .populate("Account", "AccountCode AccountName Stage Type")
    .populate(
      "TransferData.product",
      "code ProductName mastercode BoxinCarton PcsinBox TPPurchase OpeningRate",
    )
    .populate("createdBy", "firstname lastname username");

export class TransferInRepository {
  async create(data, userId, session) {
    const [created] = await InventoryTransferIn.create(
      [{ ...data, createdBy: userId }],
      { session },
    );
    return created;
  }

  async createMany(docs, session) {
    return await InventoryTransferIn.create(docs, { session, ordered: true });
  }

  async findById(_id, session) {
    return await InventoryTransferIn.findById(_id).session(session ?? null);
  }

  async findByTransferOutRef(transferOutId, session) {
    return await InventoryTransferIn.findOne({
      TransferOutRef: transferOutId,
    }).session(session ?? null);
  }

  async updateById(_id, data, session) {
    return await InventoryTransferIn.findByIdAndUpdate(_id, data, {
      new: true,
      session,
    });
  }

  async findLastTransferCode(session) {
    const last = await InventoryTransferIn.findOne({}, { TransferCode: 1 })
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
    return await withDetails(InventoryTransferIn.findById(_id)).lean();
  }

  async findDetailedByIds(ids) {
    return await withDetails(
      InventoryTransferIn.find({
        _id: objectIdIn(ids) ?? undefined,
      }).sort({ createdAt: -1 }),
    ).lean();
  }

  async findAll() {
    return await withDetails(
      InventoryTransferIn.find({}).sort({ createdAt: -1 }),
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
    return await StockModal.findByIdAndUpdate(_id, data, {
      new: true,
      session,
    });
  }

  async deleteById(_id, session) {
    return await InventoryTransferIn.findByIdAndDelete(_id).session(
      session ?? null,
    );
  }
}
