import mongoose from "mongoose";
import UserModel from "../../../model/user.model.js";
import Voucher from "../../../model/voucher.model.js";

const accountSelect = "AccountCode AccountName Stage Type";
const storeSelect = "code StoreName";
const clientSelect = "code CutomerName";
const distributorSelect = "DistrbutorSystemCode DistrbutorName";
const vendorSelect = "code VendorName";

const withDetails = (query) =>
  query
    .populate("VoucharData.Account", accountSelect)
    .populate("VoucharData.Client", clientSelect)
    .populate("VoucharData.Distrbutor", distributorSelect)
    .populate("VoucharData.vendor", vendorSelect)
    .populate("VoucharData.store", storeSelect)
    .populate("createdBy", "firstname lastname username");

export class JournalVoucherRepository {
  async create(data, session) {
    const [created] = await Voucher.create([data], { session });
    return created;
  }

  async findById(_id, session) {
    return await Voucher.findById(_id).session(session ?? null);
  }

  async findUserCloseMonths(userId) {
    const user = await UserModel.findById(userId)
      .select("userCloseMonth")
      .lean();
    return user?.userCloseMonth || [];
  }

  async findLastJvNumberForMonth(prefix, session) {
    const last = await Voucher.findOne(
      {
        VoucherType: "JV",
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
      Voucher.findOne({ _id, VoucherType: "JV" }),
    ).lean();
  }

  async findAll() {
    return await withDetails(
      Voucher.find({ VoucherType: "JV" }).sort({ createdAt: -1 }),
    ).lean();
  }
}
