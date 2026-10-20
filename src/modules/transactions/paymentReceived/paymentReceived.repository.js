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
