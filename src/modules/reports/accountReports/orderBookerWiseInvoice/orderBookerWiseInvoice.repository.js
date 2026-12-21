import mongoose from "mongoose";
import { Voucher } from "../../../../model/voucher.model.js";
import { OrderDc } from "../../../distributor/deliveryChallan/deliveryChallan.model.js";
import { DistrbutorInvoice } from "../../../distributor/saleInvoice/saleInvoice.model.js";
import { DistributorSaleOrder } from "../../../distributor/saleOrder/saleOrder.model.js";
import { Distributor } from "../../../setups/distributorSetups/distributor/distributor.model.js";
import { DistributorOrderBooker } from "../../../setups/distributorSetups/distributorOrderBooker/distributorOrderBooker.model.js";
import { Customer } from "../../../setups/customerSetups/customer/customer.model.js";
import { OrderBooker } from "../../../setups/customerSetups/orderBooker/orderBooker.model.js";
import { SalesInvoice } from "../../../transactions/saleInvoice/salesInvoice.model.js";
import { ClientOpening } from "../../../setups/openings/clientOpening/clientOpening.model.js";
import { Store } from "../../../setups/userSetups/store/store.model.js";
import { Sku } from "../../../setups/productSetup/sku/sku.model.js";

const AGG = { allowDiskUse: true };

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

const voucherDateKey = {
  $substrBytes: [{ $toString: { $ifNull: ["$VoucherDate", ""] } }, 0, 10],
};

const asNum = (value) => {
  const n = Number(
    typeof value === "string" ? String(value).replace(/,/g, "").trim() : value,
  );
  return Number.isFinite(n) ? n : 0;
};

export class OrderBookerWiseInvoiceRepository {
  async findBooker(orderBookerId) {
    const ids = toMatchIds([orderBookerId]);
    if (!ids.length) return null;
    const distributorBooker = await DistributorOrderBooker.collection.findOne(
      { _id: { $in: ids }, softDelete: { $ne: true } },
      { projection: { OrderBookerName: 1, code: 1 } },
    );
    if (distributorBooker) {
      return { ...distributorBooker, bookerKind: "distributor" };
    }
    const customerBooker = await OrderBooker.collection.findOne(
      { _id: { $in: ids }, softDelete: { $ne: true } },
      { projection: { OrderBookerName: 1, code: 1, salesFlowRef: 1 } },
    );
    if (customerBooker) {
      return { ...customerBooker, bookerKind: "customer" };
    }
    return null;
  }

  async findDistributor(clientId) {
    const ids = toMatchIds([clientId]);
    if (!ids.length) return null;
    return Distributor.collection.findOne(
      { _id: { $in: ids }, softDelete: { $ne: true } },
      {
        projection: {
          DistrbutorName: 1,
          DistrbutorSystemCode: 1,
          OldCode: 1,
          City: 1,
          OrderBooker: 1,
        },
      },
    );
  }

  async findDistributorsByBooker(orderBookerId) {
    const ids = toMatchIds([orderBookerId]);
    if (!ids.length) return [];
    return Distributor.collection
      .find(
        {
          OrderBooker: { $in: ids },
          softDelete: { $ne: true },
        },
        {
          projection: {
            DistrbutorName: 1,
            DistrbutorSystemCode: 1,
            OldCode: 1,
            City: 1,
          },
        },
      )
      .sort({ DistrbutorName: 1 })
      .toArray();
  }

  async findCustomersByIds(customerIds = []) {
    const ids = toMatchIds(customerIds);
    if (!ids.length) return [];
    return Customer.collection
      .find(
        { _id: { $in: ids }, softDelete: { $ne: true } },
        {
          projection: {
            CutomerName: 1,
            CustomerName: 1,
            SalesFlowRef: 1,
            code: 1,
          },
        },
      )
      .sort({ CutomerName: 1 })
      .toArray();
  }

  async findCustomerIdsBySalesBooker(orderBookerId) {
    const ids = toMatchIds([orderBookerId]);
    if (!ids.length) return [];
    const clientIds = await SalesInvoice.collection.distinct("Client", {
      OrderBooker: { $in: ids },
    });
    return [...new Set(clientIds.map((id) => String(id || "")).filter(Boolean))];
  }

  async findSalesInvoices({ startDate, endDate, orderBookerId, customerIds }) {
    const bookerIds = toMatchIds([orderBookerId]);
    const clientIds = toMatchIds(customerIds);
    if (!bookerIds.length || !clientIds.length) return [];
    return SalesInvoice.collection
      .find({
        SalesInvoiceDate: { $gte: String(startDate), $lte: String(endDate) },
        OrderBooker: { $in: bookerIds },
        Client: { $in: clientIds },
      })
      .sort({ SalesInvoiceDate: 1, SalesInvoice: 1 })
      .toArray();
  }

  async findInvoices({ startDate, endDate, distributorIds }) {
    const ids = toMatchIds(distributorIds);
    if (!ids.length) return [];
    const idStrings = [
      ...new Set(ids.map((id) => String(id)).filter(Boolean)),
    ];

    return DistrbutorInvoice.collection
      .aggregate(
        [
          {
            $match: {
              InvoiceDate: { $gte: String(startDate), $lte: String(endDate) },
              Distrbutor: { $in: ids },
            },
          },
          { $sort: { InvoiceDate: 1, DitributorInvoiceCode: 1 } },
        ],
        AGG,
      )
      .toArray()
      .then((rows) =>
        rows.filter((row) =>
          idStrings.includes(String(row.Distrbutor || "")),
        ),
      );
  }

  async withOrderRemarks(invoices = []) {
    const list = Array.isArray(invoices) ? invoices : [];
    if (!list.length) return list;

    const cleanOrderRemark = (value) => {
      const remark = value == null ? "" : String(value).trim();
      if (!remark) return "";
      return remark.startsWith("Remarks") ? remark.slice(8).trim() : remark;
    };

    const dcNumbers = [
      ...new Set(
        list
          .map((invoice) => invoice?.DcNumber)
          .filter(Boolean)
          .map(String),
      ),
    ];
    if (!dcNumbers.length) {
      return list.map((invoice) => ({
        ...invoice,
        Remarks: cleanOrderRemark(invoice?.Remarks),
        BiltyNumber: invoice?.BiltyNumber || "",
      }));
    }

    const dcs = await OrderDc.find({ DCCode: { $in: dcNumbers } })
      .select({ DCCode: 1, BiltyNumber: 1, "DCData.Order": 1, "DCData.OrderCode": 1 })
      .lean();

    const orderFromDc = (dc) =>
      (dc?.DCData || [])
        .map((row) => row?.Order || row?.OrderCode)
        .find((code) => code != null && code !== "");

    const orderCodes = [
      ...new Set(
        dcs
          .map(orderFromDc)
          .filter((code) => code != null && code !== "")
          .map(String),
      ),
    ];
    const orders = orderCodes.length
      ? await DistributorSaleOrder.find({ OrderCode: { $in: orderCodes } })
          .select({ OrderCode: 1, Remarks: 1 })
          .lean()
      : [];

    const dcByCode = new Map(dcs.map((dc) => [String(dc.DCCode), dc]));
    const remarkByOrder = new Map(
      orders.map((order) => [
        String(order.OrderCode),
        cleanOrderRemark(order.Remarks),
      ]),
    );

    return list.map((invoice) => {
      const dc = dcByCode.get(String(invoice?.DcNumber));
      const orderCode = orderFromDc(dc);
      return {
        ...invoice,
        Remarks:
          orderCode != null && orderCode !== ""
            ? remarkByOrder.get(String(orderCode)) || ""
            : cleanOrderRemark(invoice?.Remarks),
        BiltyNumber: dc?.BiltyNumber || invoice?.BiltyNumber || "",
      };
    });
  }

  async findOpeningForStart(startDate) {
    const day = String(startDate);
    return ClientOpening.collection.findOne(
      {
        softDelete: { $ne: true },
        DateStart: { $lte: day },
        DateEnd: { $gte: day },
      },
      { sort: { DateStart: -1 } },
    );
  }

  async findVoucherLines({ from, to, clientIds, lineType }) {
    if (!from || !to || from > to || !clientIds.length) return [];
    const matchIds = toMatchIds(clientIds);
    const keepLineIndex = lineType === "VoucherBefore";

    const pipeline = [
      {
        $match: {
          softDelete: { $ne: true },
          "VoucharData.Client": { $in: matchIds },
        },
      },
      { $addFields: { _voucherDay: voucherDateKey } },
      { $match: { _voucherDay: { $gte: String(from), $lte: String(to) } } },
      {
        $unwind: keepLineIndex
          ? { path: "$VoucharData", includeArrayIndex: "lineIndex" }
          : "$VoucharData",
      },
      {
        $match: {
          $expr: {
            $in: [{ $toString: "$VoucharData.Client" }, clientIds.map(String)],
          },
        },
      },
      {
        $project: {
          _id: 0,
          id: { $toString: "$_id" },
          Account: { $toString: { $ifNull: ["$VoucharData.Account", ""] } },
          VoucherNumber: 1,
          status: 1,
          VoucherDate: "$_voucherDay",
          Client: { $toString: { $ifNull: ["$VoucharData.Client", ""] } },
          Credit: {
            $convert: {
              input: "$VoucharData.Credit",
              to: "double",
              onError: 0,
              onNull: 0,
            },
          },
          Debit: {
            $convert: {
              input: "$VoucharData.Debit",
              to: "double",
              onError: 0,
              onNull: 0,
            },
          },
          Ref: {
            $ifNull: ["$VoucharData.ClientRef2", "$VoucharData.Ref"],
          },
          Narration: { $ifNull: ["$VoucharData.Narration", ""] },
          Type: { $literal: lineType },
          store: {
            $ifNull: [
              "$VoucharData.store",
              { $ifNull: ["$VoucharData.Store", "0"] },
            ],
          },
          Chq: { $ifNull: ["$ChequeNumber", "$Cheque"] },
          lineIndex: keepLineIndex ? "$lineIndex" : { $literal: 0 },
        },
      },
    ];

    return Voucher.collection.aggregate(pipeline, AGG).toArray();
  }

  async findStoresByIds(ids = []) {
    const oids = toMatchIds(ids);
    if (!oids.length) return [];
    return Store.collection
      .find({ _id: { $in: oids } }, { projection: { StoreName: 1 } })
      .toArray();
  }

  async findProductsByIds(ids = []) {
    const oids = toMatchIds(ids);
    if (!oids.length) return [];
    return Sku.collection
      .find(
        { _id: { $in: oids } },
        { projection: { ProductName: 1, code: 1, mastercode: 1 } },
      )
      .toArray();
  }
}

export const asNumOf = asNum;
export const textOf = text;
