import mongoose from "mongoose";
import UserModel from "../../../model/user.model.js";
import Voucher from "../../../model/voucher.model.js";
import { findMaxNumericCode } from "../../../utils/findMaxCode.js";
import { PaymentReceived } from "./paymentReceived.model.js";

const withDetails = (query) =>
  query
    .populate("ReciptMainAccount", "AccountCode AccountName Stage Type")
    .populate("ReciptData.Account", "AccountCode AccountName Stage Type")
    .populate("ReciptData.Client", "code CutomerName")
    .populate("ReciptData.store", "code StoreName")
    .populate("Voucher", "VoucherNumber VoucherType VoucherDate status")
    .populate("createdBy", "firstname lastname username");

export class PaymentReceivedRepository {
  async create(data, session) {
    const [created] = await PaymentReceived.create([data], { session });
    return created;
  }

  async findById(_id, session) {
    return await PaymentReceived.findById(_id).session(session ?? null);
  }

  async findLeanById(_id, session) {
    return await PaymentReceived.findById(_id)
      .session(session ?? null)
      .lean();
  }

  async deleteById(_id, session) {
    return await PaymentReceived.findByIdAndDelete(_id).session(session ?? null);
  }

  async updateById(_id, data, session) {
    return await PaymentReceived.findByIdAndUpdate(_id, data, {
      returnDocument: 'after',
      session,
    });
  }

  /** Last numeric receipt number only. PRC… values are voucher numbers. */
  async findLastReciptNumber(session) {
    return findMaxNumericCode(PaymentReceived, "ReciptNumber", {
      filter: { ReciptNumber: mongoose.trusted({ $regex: "^[0-9]+$" }) },
      session,
    });
  }

  async findLastPrcNumberForMonth(prefix, session) {
    return findMaxNumericCode(Voucher, "VoucherNumber", {
      filter: { VoucherType: "PRC" },
      prefix,
      session,
    });
  }

  async findDetailedById(_id) {
    return await withDetails(PaymentReceived.findById(_id)).lean();
  }

  /** GL / voucher click may pass posted Voucher._id instead of PaymentReceived._id. */
  async findDetailedByVoucherId(voucherId) {
    if (!voucherId) return null;
    return await withDetails(
      PaymentReceived.findOne({ Voucher: voucherId }),
    ).lean();
  }

  async findDetailedByReciptNumber(ReciptNumber) {
    const number = String(ReciptNumber ?? "").trim();
    if (!number) return null;
    return await withDetails(
      PaymentReceived.findOne({ ReciptNumber: number }),
    ).lean();
  }

  async findAll() {
    return await withDetails(
      PaymentReceived.find({}).sort({ createdAt: -1 }),
    ).lean();
  }

  listFilter(forDis, search, openOnly = false) {
    const filter = {};
    const value = String(forDis || "").trim().toLowerCase();
    if (value === "yes") filter.forDis = "Yes";
    if (value === "no") filter.forDis = "No";
    const text = String(search || "").trim();
    if (text) {
      const escaped = text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.ReciptNumber = mongoose.trusted({
        $regex: escaped,
        $options: "i",
      });
    }
    if (openOnly) {
      filter.$nor = [
        { status: true },
        { status: 1 },
        {
          status: {
            $in: [
              "Accepted",
              "accepted",
              "true",
              "True",
              "1",
              "post",
              "Post",
              "POST",
            ],
          },
        },
      ];
    }
    return filter;
  }

  /** Lightweight list (keep ReciptData for debit/credit totals). */
  listQuery(forDis, search, openOnly = false) {
    return withDetails(
      PaymentReceived.find(this.listFilter(forDis, search, openOnly)).sort({
        createdAt: -1,
      }),
    );
  }

  /** Offset page; page is 1-based. Optional forDis: Yes|No and search. */
  async findPage({ page = 1, limit = 25, forDis, search, openOnly } = {}) {
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 25));
    const skip = (safePage - 1) * safeLimit;
    const filter = this.listFilter(forDis, search, Boolean(openOnly));

    const [total, data] = await Promise.all([
      PaymentReceived.countDocuments(filter),
      this.listQuery(forDis, search, Boolean(openOnly))
        .skip(skip)
        .limit(safeLimit)
        .lean(),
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

  async findVoucherById(_id, session) {
    if (!_id || !mongoose.isValidObjectId(_id)) return null;
    return await Voucher.findOne({ _id, VoucherType: "PRC" }).session(
      session ?? null,
    );
  }

  /** Linked receipt voucher — BR after accept, or a legacy PRC. */
  async findLinkedVoucherById(_id, session) {
    if (!_id || !mongoose.isValidObjectId(_id)) return null;
    return await Voucher.findById(_id).session(session ?? null);
  }

  async findVoucherByNumber(VoucherNumber, session) {
    const number = String(VoucherNumber ?? "").trim();
    if (!number) return null;
    return await Voucher.findOne({
      VoucherNumber: number,
      VoucherType: "PRC",
    }).session(session ?? null);
  }

  async deleteVoucherById(_id, session) {
    if (!_id) return null;
    return await Voucher.findByIdAndDelete(_id, { session });
  }

  async setVoucherPosted(_id, posted, session) {
    if (!_id) return null;
    return await Voucher.findByIdAndUpdate(
      _id,
      { status: posted },
      { returnDocument: "after", session },
    );
  }
}
