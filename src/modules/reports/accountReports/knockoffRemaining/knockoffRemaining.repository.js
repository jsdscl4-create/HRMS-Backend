import mongoose from "mongoose";
import { oidList } from "../../../../utils/reportLookups.js";
import { Distributor } from "../../../setups/distributorSetups/distributor/distributor.model.js";
import { Store } from "../../../setups/userSetups/store/store.model.js";
import {
  ensureKnockoffPoolIndexes,
  loadKnockoffPoolLines,
} from "../clientAgingLedger/clientAgingLedger.knockoffPool.js";

const text = (value) => String(value ?? "").trim();

export class KnockoffRemainingRepository {
  async ensureIndexes() {
    await ensureKnockoffPoolIndexes();
  }

  async findDistributors() {
    return Distributor.collection
      .find(
        { softDelete: mongoose.trusted({ $ne: true }) },
        { projection: { DistrbutorName: 1, DistrbutorSystemCode: 1, code: 1 } },
      )
      .sort({ DistrbutorName: 1 })
      .toArray();
  }

  async findStores() {
    return Store.collection
      .find(
        { softDelete: mongoose.trusted({ $ne: true }) },
        { projection: { StoreName: 1 } },
      )
      .sort({ StoreName: 1 })
      .toArray();
  }

  async findStoresByIds(ids = []) {
    const list = ids.map(text).filter((id) => /^[a-fA-F0-9]{24}$/.test(id));
    if (!list.length) return [];
    return Store.collection
      .find(
        { _id: { $in: oidList(list) } },
        { projection: { StoreName: 1 } },
      )
      .toArray();
  }

  /**
   * Load pool lines for all distributors (or one client), optional VoucherDate range.
   */
  async findPoolLines({ clientId, startDate, endDate }) {
    let distributors;
    if (clientId) {
      distributors = await Distributor.collection
        .find(
          { _id: new mongoose.Types.ObjectId(clientId) },
          {
            projection: {
              DistrbutorName: 1,
              DistrbutorSystemCode: 1,
              code: 1,
            },
          },
        )
        .toArray();
    } else {
      distributors = await this.findDistributors();
    }

    const partyIds = distributors.map((doc) => String(doc._id));
    const byId = new Map(
      distributors.map((doc) => [
        String(doc._id),
        {
          name: text(doc.DistrbutorName),
          code: text(doc.code || doc.DistrbutorSystemCode),
        },
      ]),
    );

    const lines = await loadKnockoffPoolLines(partyIds, {
      startDate: startDate || null,
      endDate: endDate || null,
    });

    return { lines, distributorById: byId };
  }
}

export const textOf = text;
