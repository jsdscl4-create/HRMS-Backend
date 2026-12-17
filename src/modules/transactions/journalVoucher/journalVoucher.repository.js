import mongoose from "mongoose";
import UserModel from "../../../model/user.model.js";
import Voucher from "../../../model/voucher.model.js";
import { findMaxNumericCode } from "../../../utils/findMaxCode.js";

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
    return findMaxNumericCode(Voucher, "VoucherNumber", {
      filter: { VoucherType: "JV" },
      prefix,
      session,
    });
  }

  async findDetailedById(_id) {
    // Prefer JV; fall back to any voucher (Co / CoR / RSO / DCV from GL click).
    const jv = await withDetails(
      Voucher.findOne({ _id, VoucherType: "JV" }),
    ).lean();
    if (jv) return jv;
    return await withDetails(Voucher.findById(_id)).lean();
  }

  async findDetailedByVoucherNumber(VoucherNumber) {
    const number = String(VoucherNumber ?? "").trim();
    if (!number) return null;
    const jv = await withDetails(
      Voucher.findOne({ VoucherNumber: number, VoucherType: "JV" }),
    ).lean();
    if (jv) return jv;
    // Cost / other types opened from GL by voucher number (e.g. RSO000101)
    return await withDetails(
      Voucher.findOne({ VoucherNumber: number }),
    ).lean();
  }

  async findAll() {
    return await withDetails(
      Voucher.find({ VoucherType: "JV" }).sort({ createdAt: -1 }),
    ).lean();
  }
}
