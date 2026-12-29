import StockModal from "../../../../model/stock.model.js";
import { idOf, toObjectId } from "../../../../utils/objectId.js";

const productSelect =
  "ProductName code mastercode BoxinCarton PcsinBox salesFlowRef CodeRef";
const storeSelect = "StoreName code Location";
const locationSelect = "LocationName code";

/** Legacy TotalProduct.Store may be string or ObjectId — match both. */
const storeIdVariants = (storeIds = []) => {
  const variants = [];
  const seen = new Set();
  (Array.isArray(storeIds) ? storeIds : []).forEach((raw) => {
    const text = idOf(raw) || String(raw || "").trim();
    if (!text) return;
    if (!seen.has(text)) {
      seen.add(text);
      variants.push(text);
    }
    const oid = toObjectId(text);
    if (oid) {
      const key = `oid:${String(oid)}`;
      if (!seen.has(key)) {
        seen.add(key);
        variants.push(oid);
      }
    }
  });
  return variants;
};

export class TotalProductRepository {
  async findAll() {
    return await StockModal.find({})
      .populate("Product", productSelect)
      .populate("Store", storeSelect)
      .populate("Location", locationSelect)
      .lean();
  }

  /**
   * Same behavior as legacy AllProductByStore:
   * - no stores → all TotalProduct rows
   * - stores csv → { Store: { $in: storeIds } } (string + ObjectId)
   */
  async findByStoreIds(storeIds = []) {
    const list = (Array.isArray(storeIds) ? storeIds : [])
      .map((id) => String(id || "").trim())
      .filter(Boolean);

    if (!list.length) {
      return this.findAll();
    }

    const variants = storeIdVariants(list);
    return await StockModal.find({ Store: { $in: variants } })
      .populate("Product", productSelect)
      .populate("Store", storeSelect)
      .populate("Location", locationSelect)
      .lean();
  }

  async findById(_id) {
    return await StockModal.findById(_id)
      .populate("Product", productSelect)
      .populate("Store", storeSelect)
      .populate("Location", locationSelect)
      .lean();
  }

  async updateRateById(_id, { AvgRate, Amount }) {
    return await StockModal.findByIdAndUpdate(
      _id,
      { $set: { AvgRate, Amount } },
      { returnDocument: 'after' },
    )
      .populate("Product", productSelect)
      .populate("Store", storeSelect)
      .populate("Location", locationSelect)
      .lean();
  }
}
