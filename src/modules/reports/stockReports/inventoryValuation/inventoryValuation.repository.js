import { Customer } from "../../../setups/customerSetups/customer/customer.model.js";
import { Distributor } from "../../../setups/distributorSetups/distributor/distributor.model.js";
import { Location } from "../../../setups/userSetups/location/location.model.js";
import { Sku } from "../../../setups/productSetup/sku/sku.model.js";
import { Store } from "../../../setups/userSetups/store/store.model.js";
import { notDeleted } from "../../../../utils/notDeleted.js";
import { objectIdIn, toObjectId } from "../../../../utils/objectId.js";
import { callGetDataByDateProduct } from "../shared/jsErpGetDataByDate.js";

export class InventoryValuationRepository {
  async fetchProductDump({
    startDate,
    endDate,
    productId,
    locationId,
    storeIds = [],
    status = "Post",
    damage = "Fresh",
  }) {
    const query = {
      startDate: String(startDate),
      endDate: String(endDate),
      status,
      damage,
      product: String(productId),
      Location: locationId ? String(locationId) : "",
      Store: Array.isArray(storeIds) ? storeIds.join(",") : String(storeIds || ""),
    };
    const rows = await callGetDataByDateProduct(query);
    return Array.isArray(rows) ? rows : [];
  }

  async findProductById(productId) {
    const id = toObjectId(productId);
    if (!id) return null;
    return Sku.findOne({ _id: id, ...notDeleted })
      .select("ProductName salesFlowRef mastercode code")
      .lean();
  }

  async findStoresByIds(storeIds = []) {
    const inFilter = objectIdIn(storeIds);
    if (!inFilter) return [];
    return Store.find({ _id: inFilter, ...notDeleted })
      .select("StoreName Location")
      .lean();
  }

  async findLocationsByIds(locationIds = []) {
    const inFilter = objectIdIn(locationIds);
    if (!inFilter) return [];
    return Location.find({ _id: inFilter, ...notDeleted })
      .select("LocationName")
      .lean();
  }

  async findLocationById(locationId) {
    const id = toObjectId(locationId);
    if (!id) return null;
    return Location.findOne({ _id: id, ...notDeleted })
      .select("LocationName")
      .lean();
  }

  async findClientsByIds(clientIds = []) {
    const inFilter = objectIdIn(clientIds);
    if (!inFilter) return [];
    const [customers, distributors] = await Promise.all([
      Customer.find({ _id: inFilter, ...notDeleted })
        .select("CutomerName CustomerName")
        .lean(),
      Distributor.find({ _id: inFilter, ...notDeleted })
        .select("DistrbutorName DistributorName")
        .lean(),
    ]);
    return { customers, distributors };
  }
}

export const inventoryValuationRepository = new InventoryValuationRepository();
