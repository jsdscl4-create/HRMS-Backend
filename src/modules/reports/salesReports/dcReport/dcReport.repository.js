import mongoose from "mongoose";
import { OrderDc } from "../../../distributor/deliveryChallan/deliveryChallan.model.js";
import { Distributor } from "../../../setups/distributorSetups/distributor/distributor.model.js";
import { City } from "../../../setups/distributorSetups/city/city.model.js";
import { Store } from "../../../setups/userSetups/store/store.model.js";
import { Sku } from "../../../setups/productSetup/sku/sku.model.js";
import { idMatchList } from "../../../../utils/objectId.js";
import { nextDay } from "./dcReport.algorithm.js";

const toObjectIds = (ids) =>
  [
    ...new Set(
      (ids || [])
        .map((id) => String(id ?? "").trim())
        .filter((id) => mongoose.isValidObjectId(id)),
    ),
  ].map((id) => new mongoose.Types.ObjectId(id));

/** Native collection lookup — avoids schema cast issues with legacy string ids. */
const byId = async (model, ids, fieldList) => {
  const matchIds = idMatchList(ids);
  if (!matchIds.length) return new Map();
  const projection = { _id: 1 };
  for (const field of String(fieldList || "")
    .split(/\s+/)
    .filter(Boolean)) {
    projection[field] = 1;
  }
  const rows = await model.collection
    .find({ _id: { $in: matchIds } }, { projection })
    .toArray();
  return new Map(rows.map((row) => [String(row._id), row]));
};

export class DcReportRepository {
  async findDistributorIdsByCity(cityId) {
    if (!cityId) return [];
    const cityKey = String(cityId);
    const filter = mongoose.isValidObjectId(cityKey)
      ? { City: { $in: [cityKey, new mongoose.Types.ObjectId(cityKey)] } }
      : { City: cityKey };
    const rows = await Distributor.collection
      .find(filter, { projection: { _id: 1 } })
      .toArray();
    return rows.map((row) => String(row._id));
  }

  async findDocs({
    startDate,
    endDate,
    statusMatch,
    distributorIds,
    locationId,
    storeId,
    storeIds,
    productIds,
    filterProducts,
  }) {
    const match = {
      DCDate: { $gte: String(startDate), $lt: nextDay(String(endDate)) },
      ...statusMatch,
    };
    if (distributorIds?.length) {
      const oids = toObjectIds(distributorIds);
      match.Distrbutor = {
        $in: [...oids, ...oids.map(String)],
      };
    }
    if (locationId) {
      match.Location = mongoose.isValidObjectId(locationId)
        ? {
            $in: [String(locationId), new mongoose.Types.ObjectId(locationId)],
          }
        : String(locationId);
    }
    const scopedStores = Array.isArray(storeIds) && storeIds.length
      ? storeIds
      : storeId
        ? [storeId]
        : [];
    if (scopedStores.length) {
      const values = [];
      for (const id of scopedStores) {
        values.push(String(id));
        if (mongoose.isValidObjectId(id)) {
          values.push(new mongoose.Types.ObjectId(id));
        }
      }
      match.Store = { $in: values };
    }
    if (filterProducts && productIds?.length) {
      const oids = toObjectIds(productIds);
      match["DCData.product"] = {
        $in: [...oids, ...oids.map(String)],
      };
    }

    // Native collection — legacy PostStatus values (Deliverd / False) bypass schema enum
    return OrderDc.collection
      .find(match, {
        projection: {
          DCCode: 1,
          DCDate: 1,
          Distrbutor: 1,
          Location: 1,
          Store: 1,
          PostStatus: 1,
          BiltyNumber: 1,
          Invoice: 1,
          DCData: 1,
        },
      })
      .toArray();
  }

  async loadLookups(docs) {
    const lineProductIds = [];
    const distributorIdList = [];
    const storeIds = [];
    for (const doc of docs) {
      distributorIdList.push(doc.Distrbutor);
      storeIds.push(doc.Store);
      for (const line of doc.DCData || []) {
        lineProductIds.push(line?.product);
      }
    }

    const [products, distributors, stores] = await Promise.all([
      byId(Sku, lineProductIds, "ProductName salesFlowRef BoxinCarton TPSale"),
      byId(
        Distributor,
        distributorIdList,
        "DistrbutorName DistrbutorSystemCode City",
      ),
      byId(Store, storeIds, "StoreName"),
    ]);

    const cities = await byId(
      City,
      [...distributors.values()].map((item) => item.City),
      "CityName",
    );

    return {
      products,
      distributors,
      stores: new Map(
        [...stores.entries()].map(([id, store]) => [id, store.StoreName || ""]),
      ),
      cities: new Map(
        [...cities.entries()].map(([id, city]) => [id, city.CityName || ""]),
      ),
    };
  }
}

export const dcReportRepository = new DcReportRepository();
