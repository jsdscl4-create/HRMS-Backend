import mongoose from "mongoose";
import { SalesInvoice } from "../../../transactions/saleInvoice/salesInvoice.model.js";
import { DistrbutorInvoice } from "../../../distributor/saleInvoice/saleInvoice.model.js";
import { Sku } from "../../../setups/productSetup/sku/sku.model.js";
import { Customer } from "../../../setups/customerSetups/customer/customer.model.js";
import { Distributor } from "../../../setups/distributorSetups/distributor/distributor.model.js";
import { idMatchList } from "../../../../utils/objectId.js";
import { voucherAmountExpr } from "../../../../utils/voucherAmount.js";

const toObjectIds = (ids) =>
  [
    ...new Set(
      (ids || [])
        .map((id) => String(id ?? "").trim())
        .filter((id) => mongoose.isValidObjectId(id)),
    ),
  ].map((id) => new mongoose.Types.ObjectId(id));

const storeFilter = (storeIds) => {
  const oids = toObjectIds(storeIds);
  if (!oids.length) return {};
  // Store is stored as string ids in legacy invoices — keep both shapes.
  return { Store: { $in: [...oids, ...oids.map(String)] } };
};

const numExpr = (input) => voucherAmountExpr(input);

/**
 * Parity with JS-ERP getTaxReport distributor line mapping:
 * - totalBox: DeliveredBox ?? totalBox ?? BOX
 * - TotalValueExclGst: Amount ?? TotalValueExclGst
 * - TradeOffer: TradeOffer ?? discount  (NOT SpecialTO / specialdiscount)
 */
const normalizeDistributorLine = (line) => ({
  product: line?.product,
  totalBox:
    line?.DeliveredBox ?? line?.totalBox ?? line?.BOX ?? 0,
  TotalValueExclGst: line?.Amount ?? line?.TotalValueExclGst ?? 0,
  Gst: line?.Gst ?? 0,
  TradeOffer: line?.TradeOffer ?? line?.discount ?? 0,
  AdvanceTax: line?.AdvanceTax ?? 0,
  netAmunt: line?.netAmunt ?? line?.netAmount ?? 0,
});

const normalizeSalesInvoice = (doc) => ({
  SalesFlowRef: doc.SalesFlowRef || doc.SalesInvoice || "",
  SalesInvoiceDate: doc.SalesInvoiceDate || "",
  Client: doc.Client,
  Store: doc.Store,
  source: "sales",
  partyKind: "customer",
  SalesData: Array.isArray(doc.SalesData) ? doc.SalesData : [],
});

const normalizeDistributorInvoice = (doc) => ({
  SalesFlowRef: doc.DitributorInvoiceCode || doc.DcNumber || "",
  SalesInvoiceDate: doc.InvoiceDate || "",
  Client: doc.Distrbutor,
  Store: doc.Store,
  source: "distributor",
  partyKind: "distributor",
  SalesData: (Array.isArray(doc.InvoiceData) ? doc.InvoiceData : []).map(
    normalizeDistributorLine,
  ),
});

export class TaxReportRepository {
  /**
   * Same invoice set as JS-ERP getTaxReport:
   * - posted SalesInvoice
   * - DistrbutorInvoice by date(+store) only — no PostStatus filter
   */
  async findInvoices({ startDate, endDate, storeIds }) {
    const dateStart = String(startDate);
    const dateEnd = String(endDate);
    const storeMatch = storeFilter(storeIds);

    const salesMatch = {
      SalesInvoiceDate: { $gte: dateStart, $lte: dateEnd },
      PostStatus: true,
      ...storeMatch,
    };

    const distMatch = {
      InvoiceDate: { $gte: dateStart, $lte: dateEnd },
      ...storeMatch,
    };

    const [salesDocs, distDocs] = await Promise.all([
      SalesInvoice.collection
        .find(salesMatch, {
          projection: {
            SalesInvoice: 1,
            SalesFlowRef: 1,
            SalesInvoiceDate: 1,
            Client: 1,
            Store: 1,
            SalesData: 1,
          },
        })
        .toArray(),
      DistrbutorInvoice.collection
        .find(distMatch, {
          projection: {
            DitributorInvoiceCode: 1,
            DcNumber: 1,
            InvoiceDate: 1,
            Distrbutor: 1,
            Store: 1,
            InvoiceData: 1,
          },
        })
        .toArray(),
    ]);

    return [
      ...salesDocs.map(normalizeSalesInvoice),
      ...distDocs.map(normalizeDistributorInvoice),
    ];
  }

  async loadLookups(invoices) {
    const productIds = [];
    const customerIds = [];
    const distributorIds = [];

    for (const invoice of invoices) {
      if (invoice.partyKind === "distributor" || invoice.source === "distributor") {
        distributorIds.push(invoice.Client);
      } else {
        customerIds.push(invoice.Client);
      }
      for (const line of invoice.SalesData || []) {
        productIds.push(line?.product);
      }
    }

    const productOids = idMatchList(productIds);
    const customerOids = idMatchList(customerIds);
    const distributorOids = idMatchList(distributorIds);

    const [products, customers, distributors] = await Promise.all([
      productOids.length
        ? Sku.collection
            .find(
              { _id: { $in: productOids } },
              {
                projection: {
                  ProductName: 1,
                  HSCODE: 1,
                  hsCode: 1,
                  SaleType: 1,
                  PcsinBox: 1,
                  GRAM: 1,
                },
              },
            )
            .toArray()
        : [],
      customerOids.length
        ? Customer.collection
            .find(
              { _id: { $in: customerOids } },
              {
                projection: {
                  CutomerName: 1,
                  NTN: 1,
                  OwnerCnic: 1,
                  Registered: 1,
                  buyerProvince: 1,
                  Address: 1,
                },
              },
            )
            .toArray()
        : [],
      distributorOids.length
        ? Distributor.collection
            .find(
              { _id: { $in: distributorOids } },
              {
                projection: {
                  DistrbutorName: 1,
                  NTN: 1,
                  OwnerCnic: 1,
                  CNICNo: 1,
                  STNStatus: 1,
                  NTNStatus: 1,
                  Address1: 1,
                  Province: 1,
                },
              },
            )
            .toArray()
        : [],
    ]);

    const productMap = new Map(
      products.map((row) => [String(row._id), row]),
    );

    const parties = new Map();
    for (const row of customers) {
      parties.set(String(row._id), {
        name: row.CutomerName || "",
        ntn: row.NTN || "",
        cnic: row.OwnerCnic || "",
        // Old getTaxReport: Registered == "1"
        registered: String(row.Registered ?? "") === "1" ? "1" : "0",
        province: row.buyerProvince || "Sindh",
        address: row.CutomerName || row.Address || "Karachi",
      });
    }
    for (const row of distributors) {
      // Old getTaxReport: STNStatus/NTNStatus === "Registered"
      const registered =
        row.STNStatus === "Registered" ||
        row.NTNStatus === "Registered" ||
        String(row.Registered ?? "") === "1"
          ? "1"
          : "0";
      parties.set(String(row._id), {
        name: row.DistrbutorName || "",
        ntn: row.NTN || "",
        cnic: row.OwnerCnic || row.CNICNo || "",
        registered,
        province: row.Province || "Sindh",
        address: row.Address1 || row.DistrbutorName || "Karachi",
      });
    }

    return { products: productMap, parties };
  }
}

export const taxReportRepository = new TaxReportRepository();
