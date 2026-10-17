import mongoose from "mongoose";
import Voucher from "../../../model/voucher.model.js";

const withDetails = (query) =>
  query
    .populate("VoucharData.Account", "AccountCode AccountName Stage Type")
    .populate("VoucharData.store", "code StoreName")
    .populate("createdBy", "firstname");

export class BankPaymentRepository {
  async create(data, session) {
    const [created] = await Voucher.create([data], { session });
    return created;
  }

  async findById(_id, session) {
    return await Voucher.findById(_id).session(session ?? null);
  }

  async updateById(_id, data, session) {
    return await Voucher.findByIdAndUpdate(_id, data, {
      new: true,
      session,
    });
  }

  async deleteById(_id, session) {
    return await Voucher.findByIdAndDelete(_id, { session });
  }

  async findLastBpNumberForMonth(prefix, session) {
    const last = await Voucher.findOne(
      {
        VoucherType: "BP",
        VoucherNumber: mongoose.trusted({
          $regex: `^${prefix}`,
        }),
      },
      { VoucherNumber: 1 },
    )
      .sort({ VoucherNumber: -1 })
      .session(session ?? null)
      .lean();
    return last?.VoucherNumber;
  }

  async findDetailedById(_id) {
    return await withDetails(
      Voucher.findOne({ _id, VoucherType: "BP" }),
    ).lean();
  }

  async findAll() {
    return await withDetails(
      Voucher.find({ VoucherType: "BP" }).sort({ createdAt: -1 }),
    ).lean();
  }
}
