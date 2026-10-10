import mongoose from "mongoose";
import { Sku } from "../../productSetup/sku/sku.model.js";
import { PriceList } from "./priceList.model.js";

const objectIdHex = /^[a-fA-F0-9]{24}$/;

const asId = (value) => String(value?._id || value || "");

const hydrateProducts = async (records) => {
  const list = (Array.isArray(records) ? records : [records]).filter(Boolean);
  const ids = [
    ...new Set(
      list.flatMap((record) =>
        (record.PriceListData || [])
          .map((row) => asId(row.Product))
          .filter((id) => objectIdHex.test(id)),
      ),
    ),
  ];
  if (!ids.length) return records;

  const products = await Sku.find({
    _id: mongoose.trusted({ $in: ids }),
  }).lean();
  const productMap = new Map(products.map((doc) => [String(doc._id), doc]));

  const attach = (record) => ({
    ...record,
    PriceListData: (record.PriceListData || []).map((row) => ({
      ...row,
      Product: productMap.get(asId(row.Product)) || row.Product || null,
    })),
  });

  return Array.isArray(records) ? list.map(attach) : attach(list[0]);
};

const withCreator = (query) => query.populate("createdBy", "firstname").populate("updatedBy", "firstname")
  .populate("PriceListData.Product", "ProductName");

export class PriceListRepository {
  async create(data, userId) {
    const created = await PriceList.create({ ...data, createdBy: userId });
    return await this.findDetailedById(created._id);
  }

  async findById(_id) {
    return await PriceList.findOne({ _id, softDelete: false });
  }

  async findDetailedById(_id) {
    const record = await withCreator(PriceList.findById(_id)).lean();
    return await hydrateProducts(record);
  }

  async findLastNumber() {
    const last = await PriceList.findOne({}, { PriceListNumber: 1 })
      .sort({ _id: -1 })
      .lean();
    return last?.PriceListNumber;
  }

  async updateById(_id, data, userId) {
    await PriceList.findByIdAndUpdate(
      _id,
      { ...data, updatedBy: userId },
      { new: true },
    );
    return await this.findDetailedById(_id);
  }

  async findAll() {
    const records = await withCreator(
      PriceList.find({ softDelete: false }).sort({ createdAt: -1 }),
    ).lean();
    return await hydrateProducts(records);
  }
}
