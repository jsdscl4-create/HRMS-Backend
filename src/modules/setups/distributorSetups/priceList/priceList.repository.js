import { notDeleted } from "../../../../utils/notDeleted.js";
import { idOf, objectIdIn, toObjectId } from "../../../../utils/objectId.js";
import { Sku } from "../../productSetup/sku/sku.model.js";
import { PriceList } from "./priceList.model.js";

const objectIdHex = /^[a-fA-F0-9]{24}$/;

const lineProductId = (row) => idOf(row?.Product ?? row?.product);

const hydrateProducts = async (records) => {
  const list = (Array.isArray(records) ? records : [records]).filter(Boolean);
  const ids = [
    ...new Set(
      list.flatMap((record) =>
        (record.PriceListData || [])
          .map((row) => lineProductId(row))
          .filter((id) => objectIdHex.test(id)),
      ),
    ),
  ];
  if (!ids.length) return records;

  const products = await Sku.find({
    _id: objectIdIn(ids) ?? undefined,
  }).lean();
  const productMap = new Map(products.map((doc) => [String(doc._id), doc]));

  const attach = (record) => ({
    ...record,
    PriceListData: (record.PriceListData || []).map((row) => {
      const productId = lineProductId(row);
      const product =
        productMap.get(productId) || row.Product || row.product || null;
      return {
        ...row,
        Product: product,
      };
    }),
  });

  return Array.isArray(records) ? list.map(attach) : attach(list[0]);
};

const withCreator = (query) =>
  query
    .populate("createdBy", "firstname")
    .populate("updatedBy", "firstname")
    .populate("PriceListData.Product", "ProductName code CodeRef");

export class PriceListRepository {
  async create(data, userId) {
    const created = await PriceList.create({ ...data, createdBy: userId });
    return await this.findDetailedById(created._id);
  }

  async findById(_id) {
    const id = toObjectId(_id);
    if (!id) return null;
    return await PriceList.findOne({ _id: id, ...notDeleted });
  }

  async findDetailedById(_id) {
    const id = toObjectId(_id);
    if (!id) return null;
    const record = await withCreator(
      PriceList.findOne({ _id: id, ...notDeleted }),
    ).lean();
    return await hydrateProducts(record);
  }

  async findDetailedByIds(ids) {
    const objectIds = objectIdIn(ids);
    if (!objectIds) return [];
    const records = await withCreator(
      PriceList.find({ _id: objectIds, ...notDeleted }).sort({ createdAt: -1 }),
    ).lean();
    return await hydrateProducts(records);
  }

  async findLastNumber() {
    const last = await PriceList.findOne({}, { PriceListNumber: 1 })
      .sort({ _id: -1 })
      .lean();
    return last?.PriceListNumber;
  }

  async updateById(_id, data, userId) {
    const id = toObjectId(_id);
    if (!id) return null;
    await PriceList.findByIdAndUpdate(
      id,
      { ...data, updatedBy: userId },
      { new: true },
    );
    return await this.findDetailedById(id);
  }

  /** Headers only — safe for dropdowns on large DBs. */
  async findOptions() {
    return await PriceList.find(notDeleted)
      .select(
        "PriceListNumber PriceListName PriceListStatus PriceListDate SchemeDateFrom SchemeDateTo createdAt",
      )
      .sort({ createdAt: -1 })
      .lean();
  }

  /**
   * Full lists without hydrating every SKU document.
   * Product populate keeps ProductName only (idOf still works).
   */
  async findAll() {
    return await withCreator(
      PriceList.find(notDeleted).sort({ createdAt: -1 }),
    ).lean();
  }
}
