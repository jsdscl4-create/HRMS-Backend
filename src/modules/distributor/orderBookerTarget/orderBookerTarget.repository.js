import { findMaxNumericCode } from "../../../utils/findMaxCode.js";
import { OrderBookerTarget } from "./orderBookerTarget.model.js";
import { OrderDc } from "../deliveryChallan/deliveryChallan.model.js";
import { DistributorSaleOrder } from "../saleOrder/saleOrder.model.js";
import { voucherAmountExpr } from "../../../utils/voucherAmount.js";

const numExpr = (field) => voucherAmountExpr(field);

export class OrderBookerTargetRepository {
  async create(data) {
    return OrderBookerTarget.create(data);
  }

  async findAll() {
    return OrderBookerTarget.find().sort({ Code: -1 }).lean();
  }

  async findById(id) {
    return OrderBookerTarget.findById(id);
  }

  async findByIdLean(id) {
    return OrderBookerTarget.findById(id).lean();
  }

  async findByBookerAndMonth(orderBooker, month, excludeId) {
    const filter = { OrderBooker: String(orderBooker), Month: String(month) };
    if (excludeId) filter._id = { $ne: excludeId };
    return OrderBookerTarget.find(filter).lean();
  }

  async findLastCode() {
    return findMaxNumericCode(OrderBookerTarget, "Code");
  }

  async findByMonth(month) {
    return OrderBookerTarget.find({ Month: String(month) }).lean();
  }

  async updateById(id, data) {
    return OrderBookerTarget.findByIdAndUpdate(id, data, { returnDocument: 'after' });
  }

  async deleteById(id) {
    return OrderBookerTarget.findByIdAndDelete(id);
  }

  async findDcLines(startDate, endDate) {
    return OrderDc.collection
      .aggregate(
        [
          { $match: { DCDate: { $gte: startDate, $lte: endDate } } },
          { $unwind: "$DCData" },
          {
            $project: {
              _id: 0,
              Client: "$Distrbutor",
              DCCode: "$DCCode",
              DCDate: "$DCDate",
              Product: "$DCData.product",
              carton: numExpr("$DCData.DeliveredBox"),
            },
          },
        ],
        { allowDiskUse: true },
      )
      .toArray();
  }

  async findOrderLines(startDate, endDate) {
    return DistributorSaleOrder.collection
      .aggregate(
        [
          { $match: { OrderDate: { $gte: startDate, $lte: endDate } } },
          { $unwind: "$OrderData" },
          {
            $project: {
              _id: 0,
              Client: "$Distrbutor",
              OrderCode: "$OrderCode",
              OrderDate: "$OrderDate",
              Product: "$OrderData.product",
              carton: numExpr("$OrderData.totalBox"),
            },
          },
        ],
        { allowDiskUse: true },
      )
      .toArray();
  }
}

export const orderBookerTargetRepository = new OrderBookerTargetRepository();
