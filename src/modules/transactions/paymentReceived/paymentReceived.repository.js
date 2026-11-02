import mongoose from "mongoose";
import UserModel from "../../../model/user.model.js";
import Voucher from "../../../model/voucher.model.js";
import { PaymentReceived } from "./paymentReceived.model.js";

const withDetails = (query) =>
  query
    .populate("ReciptMainAccount", "AccountCode AccountName Stage Type")
    .populate("ReciptData.Account", "AccountCode AccountName Stage Type")
    .populate("ReciptData.Client", "code CutomerName")
    .populate("ReciptData.store", "code StoreName")
    .populate("Voucher", "VoucherNumber VoucherType VoucherDate status")
    .populate("createdBy", "firstname");

export class PaymentReceivedRepository {
  async create(data, session) {
    const [created] = await PaymentReceived.create([data], { session });
    return created;
  }

  async findById(_id, session) {
    return await PaymentReceived.findById(_id).session(session ?? null);
  }

  async updateById(_id, data, session) {
    return await PaymentReceived.findByIdAndUpdate(_id, data, {
      new: true,
      session,
    });
  }

  async findLastReciptNumber(prefix, session) {
    const last = await PaymentReceived.findOne(
      {
        ReciptNumber: mongoose.trusted({
          $regex: `^${prefix}`,
        }),
      },
      { ReciptNumber: 1 },
    )
      .sort({ ReciptNumber: -1 })
      .session(session ?? null)
      .lean();
    return last?.ReciptNumber;
  }

  async findDetailedById(_id) {
    return await withDetails(PaymentReceived.findById(_id)).lean();
  }

  async findAll() {
    return await withDetails(
      PaymentReceived.find({}).sort({ createdAt: -1 }),
    ).lean();
  }

  listFilter(forDis) {
    const value = String(forDis || "").trim().toLowerCase();
    if (value === "yes") return { forDis: "Yes" };
    if (value === "no") return { forDis: "No" };
    return {};
  }

  /** Lightweight list (keep ReciptData for debit/credit totals). */
  listQuery(forDis) {
    return withDetails(
      PaymentReceived.find(this.listFilter(forDis)).sort({ createdAt: -1 }),
    );
  }

  /** Offset page; page is 1-based. Optional forDis: Yes|No. */
  async findPage({ page = 1, limit = 25, forDis } = {}) {
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 25));
    const skip = (safePage - 1) * safeLimit;
    const filter = this.listFilter(forDis);

    const [total, data] = await Promise.all([
      PaymentReceived.countDocuments(filter),
      this.listQuery(forDis).skip(skip).limit(safeLimit).lean(),
    ]);

    return {
      data,
      total,
      page: safePage,
      limit: safeLimit,
    };
  }

  async findUserCloseMonths(userId) {
    const user = await UserModel.findById(userId)
      .select("userCloseMonth")
      .lean();
    return user?.userCloseMonth || [];
  }

  async createVoucher(data, session) {
    const [created] = await Voucher.create([data], { session });
    return created;
  }
}
