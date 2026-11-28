import mongoose from "mongoose";
import { oidList } from "../../../../utils/reportLookups.js";
import { Distributor } from "../../../setups/distributorSetups/distributor/distributor.model.js";
import { DistributorOrderBooker } from "../../../setups/distributorSetups/distributorOrderBooker/distributorOrderBooker.model.js";
import { Attandance } from "./bookerAttendance.model.js";

const text = (value) => String(value ?? "").trim();

export class BookerAttendanceRepository {
  async ensureIndexes() {
    try {
      await Attandance.collection.createIndex({ date: 1 });
    } catch {
      /* exists */
    }
    try {
      await Attandance.collection.createIndex({ UserId: 1, date: 1 });
    } catch {
      /* exists */
    }
    try {
      await Attandance.collection.createIndex({ date: 1, markingType: 1 });
    } catch {
      /* exists */
    }
    try {
      await DistributorOrderBooker.collection.createIndex({ _id: 1 });
    } catch {
      /* exists */
    }
  }

  async findBookers() {
    return DistributorOrderBooker.collection
      .find(
        { softDelete: mongoose.trusted({ $ne: true }) },
        { projection: { OrderBookerName: 1, code: 1 } },
      )
      .sort({ OrderBookerName: 1 })
      .toArray();
  }

  /** Distributors with assigned order booker (for attendance filter). */
  async findDistributors() {
    return Distributor.collection
      .find(
        { softDelete: mongoose.trusted({ $ne: true }) },
        {
          projection: {
            DistrbutorName: 1,
            DistrbutorSystemCode: 1,
            OrderBooker: 1,
          },
        },
      )
      .sort({ DistrbutorName: 1 })
      .toArray();
  }

  async findBookerNameMap(ids = []) {
    const list = [...new Set((ids || []).map(text).filter(Boolean))];
    if (!list.length) return new Map();
    const objectIds = oidList(list.filter((id) => /^[a-fA-F0-9]{24}$/.test(id)));
    const docs = objectIds.length
      ? await DistributorOrderBooker.collection
          .find(
            { _id: { $in: objectIds } },
            { projection: { OrderBookerName: 1 } },
          )
          .toArray()
      : [];
    const map = new Map();
    docs.forEach((doc) => {
      map.set(String(doc._id), text(doc.OrderBookerName));
    });
    return map;
  }

  /**
   * Period punches with location field present (parity with SortAttandance).
   */
  async findPunches({ startDate, endDate, bookerIds = [] }) {
    const match = {
      date: { $gte: startDate, $lte: endDate },
      location: { $exists: true },
    };

    const ids = (bookerIds || []).map(text).filter(Boolean);
    if (ids.length) {
      match.$or = [{ UserId: { $in: ids } }, { orderBookerId: { $in: ids } }];
    }

    return Attandance.collection
      .aggregate(
        [
          { $match: match },
          {
            $project: {
              UserId: 1,
              orderBookerId: 1,
              bookername: 1,
              date: 1,
              time: 1,
              markingType: 1,
              location: 1,
              latitude: 1,
              longitude: 1,
            },
          },
        ],
        { allowDiskUse: true },
      )
      .toArray();
  }
}

export const textOf = text;
