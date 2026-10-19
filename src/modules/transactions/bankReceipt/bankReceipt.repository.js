import mongoose from "mongoose";
import Voucher from "../../../model/voucher.model.js";

const accountSelect = "AccountCode AccountName Stage Type";
const storeSelect = "code StoreName";
const clientSelect = "code CutomerName";

const withDetails = (query) =>
  query
    .populate("VoucherMainAccount", accountSelect)
    .populate("VoucharData.Account", accountSelect)
    .populate("VoucharData.Client", clientSelect)
    .populate("VoucharData.store", storeSelect)
    .populate("createdBy", "firstname");

export class BankReceiptRepository {
  async create(data, session) {
    const [created] = await Voucher.create([data], { session });
    return created;
  }

  async findById(_id, session) {
    return await Voucher.findById(_id).session(session ?? null);
  }

  async findLastBrNumberForMonth(prefix, session) {
    const last = await Voucher.findOne(
      {
        VoucherType: "BR",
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
      Voucher.findOne({ _id, VoucherType: "BR" }),
    ).lean();
  }

  async findAll() {
    return await withDetails(
      Voucher.find({ VoucherType: "BR" }).sort({ createdAt: -1 }),
    ).lean();
  }
}
