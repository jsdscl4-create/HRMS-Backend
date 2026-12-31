import StockModal from "../../../../model/stock.model.js";
import { Sku } from "../../../setups/productSetup/sku/sku.model.js";
import { OpeningInventory } from "../../../setups/openings/openingInventory/openingInventory.model.js";
import { Store } from "../../../setups/userSetups/store/store.model.js";
import { notDeleted } from "../../../../utils/notDeleted.js";
import { objectIdIn, refIdMatch, toObjectId } from "../../../../utils/objectId.js";
import { callLiveGetDataByDate } from "../shared/liveGetDataByDate.js";

export class InventoryValuationSummaryRepository {
  async listStoreIds() {
    const stores = await Store.find({}).select("_id").lean();
    return stores.map((store) => String(store._id)).filter(Boolean);
  }

  async findOpeningYear(asOfDate) {
    const date = String(asOfDate || "").slice(0, 10);
    if (!date) return null;
    return OpeningInventory.findOne({
      DateStart: { $lte: date },
      DateEnd: { $gte: date },
    })
      .select("DateStart DateEnd")
      .lean();
  }

  async fetchStockDump({
    asOfDate,
    storeId,
    status = "Post",
    damage = "Fresh",
  }) {
    const selected = storeId ? String(storeId) : "";
    const storeParam = selected || (await this.listStoreIds()).join(",");
    const query = {
      startDate: String(asOfDate),
      endDate: String(asOfDate),
      status,
      damage,
      Store: storeParam,
    };
    const rows = await callLiveGetDataByDate(query);
    return Array.isArray(rows) ? rows : [];
  }

  async findProductsByIds(productIds) {
    const inFilter = objectIdIn(productIds);
    if (!inFilter) return [];
    return Sku.find({ _id: inFilter, ...notDeleted })
      .select("ProductName salesFlowRef code")
      .lean();
  }

  async findStoreById(storeId) {
    const id = toObjectId(storeId);
    if (!id) return null;
    return Store.findOne({ _id: id, ...notDeleted })
      .select("StoreName")
      .lean();
  }

  async findTotalProduct(productId, storeId) {
    const product = refIdMatch(productId);
    const store = refIdMatch(storeId);
    if (!product || !store) return null;
    return StockModal.findOne({
      Product: product,
      Store: store,
    }).lean();
  }

  async updateTotalProductRate(totalProductId, { AvgRate, Amount }) {
    const id = toObjectId(totalProductId);
    if (!id) return null;
    return StockModal.findByIdAndUpdate(
      id,
      { $set: { AvgRate, Amount } },
      { returnDocument: 'after' },
    ).lean();
  }
}

export const inventoryValuationSummaryRepository =
  new InventoryValuationSummaryRepository();
