import mongoose from "mongoose";
import { notDeleted } from "../../../utils/notDeleted.js";
import { objectIdIn, toObjectId, toObjectIds } from "../../../utils/objectId.js";
import DamageProduct from "../../../model/damageProduct.model.js";
import StockModal from "../../../model/stock.model.js";
import { findStockByProductOrName } from "../../../utils/stock.js";
import { Customer } from "../../setups/customerSetups/customer/customer.model.js";
import { Sku } from "../../setups/productSetup/sku/sku.model.js";
import { findMaxNumericCode } from "../../../utils/findMaxCode.js";
import { StockReplacement } from "./stockReplacement.model.js";

const productSelect =
  "code ProductName mastercode BoxinCarton PcsinBox TPPurchase OpeningRate";

const withDetails = (query) =>
  query
    .populate("Store", "code StoreName")
    .populate("Location", "code LocationName")
    .populate("Customer", "code CutomerName")
    .populate("ReplacementData.productFrom", productSelect)
    .populate("ReplacementData.productTo", productSelect)
    .populate("createdBy", "firstname lastname username")
    .populate("updatedBy", "firstname");

export class StockReplacementRepository {
  async create(data, userId, session) {
    const [created] = await StockReplacement.create(
      [{ ...data, createdBy: userId }],
      { session },
    );
    return created;
  }

  async createMany(docs, session) {
    return await StockReplacement.create(docs, { session, ordered: true });
  }

  async findDetailedByIds(ids) {
    return await withDetails(
      StockReplacement.find({
        _id: objectIdIn(ids) ?? undefined,
      }).sort({ createdAt: -1 }),
    ).lean();
  }

  async findById(_id, session) {
    return await StockReplacement.findById(_id).session(session ?? null);
  }

  async updateById(_id, data, session) {
    return await StockReplacement.findByIdAndUpdate(_id, data, {
      returnDocument: 'after',
      session,
    });
  }

  async deleteById(_id, session) {
    return await StockReplacement.findByIdAndDelete(_id, { session });
  }

  async findLastReplacementNumber(session) {
    return findMaxNumericCode(StockReplacement, "ReplacementNumber", {
      session,
    });
  }

  async findDetailedById(_id) {
    return await withDetails(StockReplacement.findById(_id)).lean();
  }

  async findAll() {
    return await withDetails(
      StockReplacement.find({}).sort({ createdAt: -1 }),
    ).lean();
  }

  async findCustomerById(_id) {
    return await Customer.findOne({ _id, ...notDeleted }).lean();
  }

  async findProductsByIds(ids) {
    return await Sku.find({
      _id: objectIdIn(ids) ?? undefined,
      ...notDeleted,
    })
      .select(productSelect)
      .lean();
  }

  async findStock(filter, session) {
    return findStockByProductOrName(StockModal, filter, session);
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
}
