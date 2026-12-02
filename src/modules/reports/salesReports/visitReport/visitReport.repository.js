import mongoose from "mongoose";
import { DistributorSaleOrder } from "../../../distributor/saleOrder/saleOrder.model.js";
import { DistributorOrderBooker } from "../../../setups/distributorSetups/distributorOrderBooker/distributorOrderBooker.model.js";
import { Distributor } from "../../../setups/distributorSetups/distributor/distributor.model.js";

const text = (value) => String(value ?? "").trim();

const toMatchIds = (ids = []) => {
  const out = [];
  for (const id of ids) {
    const str = text(id);
    if (!str) continue;
    out.push(str);
    if (mongoose.Types.ObjectId.isValid(str)) {
      try {
        out.push(new mongoose.Types.ObjectId(str));
      } catch {
        /* skip */
      }
    }
  }
  return out;
};

export class VisitReportRepository {
  async findBooker(orderBookerId) {
    const ids = toMatchIds([orderBookerId]);
    if (!ids.length) return null;
    return DistributorOrderBooker.collection.findOne(
      { _id: { $in: ids }, softDelete: { $ne: true } },
      { projection: { OrderBookerName: 1, code: 1 } },
    );
  }

  async findOrders({ orderBookerId, startDate, endDate }) {
    const bookerIds = toMatchIds([orderBookerId]);
    if (!bookerIds.length) return [];

    return DistributorSaleOrder.collection
      .find(
        {
          OrderBookerId: { $in: bookerIds.map(String).concat(bookerIds) },
          OrderDate: { $gte: String(startDate), $lte: String(endDate) },
        },
        {
          projection: {
            OrderCode: 1,
            OrderDate: 1,
            SaleOrderDate: 1,
            Distrbutor: 1,
            DistrbutorName: 1,
            Remarks: 1,
            TotalAmount: 1,
            Visit: 1,
            orderThroughPhone: 1,
            Images: 1,
            latitude: 1,
            longitude: 1,
            location: 1,
            Address: 1,
            AddressExtracted: 1,
            PostStatus: 1,
            OrderData: 1,
          },
        },
      )
      .sort({ OrderDate: 1, OrderCode: 1 })
      .toArray();
  }

  async findDistributorNames(ids = []) {
    const oids = toMatchIds(ids).filter(
      (id) => id instanceof mongoose.Types.ObjectId,
    );
    if (!oids.length) return new Map();
    const rows = await Distributor.collection
      .find(
        { _id: { $in: oids } },
        { projection: { DistrbutorName: 1, DistrbutorSystemCode: 1 } },
      )
      .toArray();
    return new Map(
      rows.map((row) => [
        String(row._id),
        text(row.DistrbutorName) || text(row.DistrbutorSystemCode),
      ]),
    );
  }

  async updateAddress(id, { Address, AddressExtracted }) {
    const ids = toMatchIds([id]);
    if (!ids.length) return null;
    const result = await DistributorSaleOrder.collection.findOneAndUpdate(
      { _id: { $in: ids } },
      {
        $set: {
          Address: text(Address),
          AddressExtracted: text(AddressExtracted) || "Ok",
        },
      },
      {
        returnDocument: "after",
        projection: {
          Address: 1,
          AddressExtracted: 1,
          latitude: 1,
          longitude: 1,
          location: 1,
        },
      },
    );
    // Driver 4 returns { value }; driver 6+ returns the doc.
    return result?.value ?? result ?? null;
  }
}

export const textOf = text;
