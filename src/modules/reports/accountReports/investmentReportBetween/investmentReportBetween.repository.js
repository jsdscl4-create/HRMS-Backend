import { notDeleted } from "../../../../utils/notDeleted.js";
import { DistrbutorInvoice } from "../../../distributor/saleInvoice/saleInvoice.model.js";
import { Store } from "../../../setups/userSetups/store/store.model.js";
import { PurchaseInvoice } from "../../../transactions/purchaseInovice/purchaseInvoice.model.js";
import { SalesInvoice } from "../../../transactions/saleInvoice/salesInvoice.model.js";
import { SavedInvestmentReport } from "../../../dashboard/savedInvestmentReport.model.js";
import { voucherAmountExpr } from "../../../../utils/voucherAmount.js";

const AGG = { allowDiskUse: true };

const numExpr = (path) => voucherAmountExpr({
      $cond: [
        { $eq: [{ $type: path }, "string"] },
        { $trim: { input: path } },
        path,
      ],
    });

const storeIdExpr = {
  $toString: {
    $ifNull: ["$Store", { $ifNull: ["$store", ""] }],
  },
};

const dayKeyExpr = (fieldPath) => ({
  $cond: [
    { $eq: [{ $type: fieldPath }, "date"] },
    { $dateToString: { format: "%Y-%m-%d", date: fieldPath } },
    { $substrBytes: [{ $toString: fieldPath }, 0, 10] },
  ],
});

export class InvestmentReportBetweenRepository {
  async findSavedByDate(reportDate) {
    if (!reportDate) return null;
    return SavedInvestmentReport.findOne({
      reportDate: String(reportDate),
    }).lean();
  }

  /** Most recent saved snapshot (any day). */
  async findLatestSaved() {
    return SavedInvestmentReport.findOne({})
      .sort({ reportDate: -1, updatedAt: -1 })
      .lean();
  }

  async findActiveStores() {
    return Store.find({
      ...notDeleted,
      isActive: true,
    })
      .select("StoreName code isActive")
      .sort({ StoreName: 1 })
      .lean();
  }

  /**
   * Purchase totals keyed `${iso}|${storeId}` for the full range (one query).
   */
  async purchaseByDayStore(fromDay, toDay) {
    const rows = await PurchaseInvoice.collection
      .aggregate(
        [
          {
            // Legacy PurchaseSummry does not filter PostStatus — include all.
            $match: {
              PurchaseInvoiceDate: {
                $gte: String(fromDay),
                $lte: String(toDay),
              },
            },
          },
          {
            $group: {
              _id: {
                day: dayKeyExpr("$PurchaseInvoiceDate"),
                store: storeIdExpr,
              },
              total: { $sum: numExpr("$TotalAmount") },
            },
          },
        ],
        AGG,
      )
      .toArray();

    const map = new Map();
    for (const row of rows) {
      const day = String(row?._id?.day || "");
      const store = String(row?._id?.store || "");
      if (!day || !store) continue;
      map.set(`${day}|${store}`, Number(row.total) || 0);
    }
    return map;
  }

  /**
   * Sale totals (posted SL + distributor invoices) keyed `${iso}|${storeId}`.
   */
  async saleByDayStore(fromDay, toDay) {
    const sumExpr = { $sum: numExpr("$TotalAmount") };
    const storeGroup = storeIdExpr;

    const [sales, dsl] = await Promise.all([
      SalesInvoice.collection
        .aggregate(
          [
            {
              $match: {
                SalesInvoiceDate: {
                  $gte: String(fromDay),
                  $lte: String(toDay),
                },
                PostStatus: true,
              },
            },
            {
              $group: {
                _id: {
                  day: dayKeyExpr("$SalesInvoiceDate"),
                  store: storeGroup,
                },
                total: sumExpr,
              },
            },
          ],
          AGG,
        )
        .toArray(),
      DistrbutorInvoice.collection
        .aggregate(
          [
            {
              $match: {
                InvoiceDate: {
                  $gte: String(fromDay),
                  $lte: String(toDay),
                },
              },
            },
            {
              $group: {
                _id: {
                  day: dayKeyExpr("$InvoiceDate"),
                  store: storeGroup,
                },
                total: sumExpr,
              },
            },
          ],
          AGG,
        )
        .toArray(),
    ]);

    const map = new Map();
    for (const row of [...sales, ...dsl]) {
      const day = String(row?._id?.day || "");
      const store = String(row?._id?.store || "");
      if (!day || !store) continue;
      const key = `${day}|${store}`;
      map.set(key, (map.get(key) || 0) + (Number(row.total) || 0));
    }
    return map;
  }
}
