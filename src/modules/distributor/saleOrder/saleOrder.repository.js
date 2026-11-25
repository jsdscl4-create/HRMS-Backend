import mongoose from "mongoose";
import { Distributor } from "../../setups/distributorSetups/distributor/distributor.model.js";
import { DistributorSaleOrder } from "./saleOrder.model.js";

const withDetails = (query) =>
  query
    .populate(
      "Distrbutor",
      "DistrbutorSystemCode DistrbutorName City CreditLimit CreditDays checkCredit",
    )
    .populate(
      "OrderData.product",
      "code ProductCode ProductName OpeningRate RetailPrice BoxinCarton PcsinBox",
    )
    .populate("createdBy", "firstname");

export class SaleOrderRepository {
  async findDistributorById(_id) {
    return await Distributor.findById(_id).lean();
  }

  /**
   * Highest numeric OrderCode (not string sort).
   * String sort breaks once codes pass 99 or mixed prefixes exist
   * (e.g. "GALAXY…000007" sorts above "004228" → next wrongly becomes "08").
   */
  async findLastOrderCode(session) {
    const pipeline = [
      {
        $project: {
          OrderCode: 1,
          digitChars: {
            $regexFindAll: {
              input: { $ifNull: ["$OrderCode", ""] },
              regex: /\d/,
            },
          },
        },
      },
      {
        $project: {
          OrderCode: 1,
          seq: {
            $convert: {
              input: {
                $reduce: {
                  input: "$digitChars",
                  initialValue: "",
                  in: { $concat: ["$$value", "$$this.match"] },
                },
              },
              to: "long",
              onError: 0,
              onNull: 0,
            },
          },
        },
      },
      { $sort: { seq: -1 } },
      { $limit: 1 },
    ];

    const query = DistributorSaleOrder.aggregate(pipeline);
    if (session) query.session(session);
    const [last] = await query;
    return last?.OrderCode;
  }

  async create(data, session) {
    const [created] = await DistributorSaleOrder.create([data], { session });
    return created;
  }

  async findDetailedById(_id) {
    return await withDetails(DistributorSaleOrder.findById(_id)).lean();
  }

  async findAll() {
    return await withDetails(
      DistributorSaleOrder.find({}).sort({ createdAt: -1 }),
    ).lean();
  }

  listFilter(search) {
    const filter = {};
    const text = String(search || "").trim();
    if (text) {
      const escaped = text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.OrderCode = mongoose.trusted({
        $regex: escaped,
        $options: "i",
      });
    }
    return filter;
  }

  /** Lightweight list rows (no OrderData) for /DistributorSaleOrderListPage. */
  listQuery(search) {
    return DistributorSaleOrder.find(this.listFilter(search))
      .select("-OrderData")
      .populate(
        "Distrbutor",
        "DistrbutorSystemCode DistrbutorName City CreditLimit CreditDays checkCredit",
      )
      .populate("createdBy", "firstname")
      .sort({ createdAt: -1 });
  }

  /** Offset page; page is 1-based. Optional search. */
  async findPage({ page = 1, limit = 25, search } = {}) {
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 25));
    const skip = (safePage - 1) * safeLimit;
    const filter = this.listFilter(search);

    const [total, data] = await Promise.all([
      DistributorSaleOrder.countDocuments(filter),
      this.listQuery(search).skip(skip).limit(safeLimit).lean(),
    ]);

    return {
      data,
      total,
      page: safePage,
      limit: safeLimit,
    };
  }

  async updateStatus(_id, PostStatus) {
    return await DistributorSaleOrder.findByIdAndUpdate(
      _id,
      { $set: { PostStatus } },
      { new: true },
    ).lean();
  }
}
