import mongoose from "mongoose";
import UserModel from "../../../model/user.model.js";
import Voucher from "../../../model/voucher.model.js";
import { findMaxNumericCode } from "../../../utils/findMaxCode.js";

const accountSelect = "AccountCode AccountName Stage Type";
const clientSelect = "code CutomerName";
const vendorSelect = "code VendorName";

const withDetails = (query) =>
  query
    .populate("VoucherMainAccount", accountSelect)
    .populate("VoucharData.Account", accountSelect)
    .populate("VoucharData.Client", clientSelect)
    .populate("VoucharData.vendor", vendorSelect)
    .populate({
      path: "VoucharData.store",
      select: "code StoreName Location",
      populate: { path: "Location", select: "code LocationName" },
    })
    .populate("createdBy", "firstname lastname username");

export class CashReceiptRepository {
  async create(data, session) {
    const [created] = await Voucher.create([data], { session });
    return created;
  }

  async findById(_id, session) {
    return await Voucher.findById(_id).session(session ?? null);
  }

  async deleteById(_id, session) {
    return await Voucher.findByIdAndDelete(_id, { session });
  }

  async findUserCloseMonths(userId) {
    const user = await UserModel.findById(userId)
      .select("userCloseMonth")
      .lean();
    return user?.userCloseMonth || [];
  }

  async findLastCrNumberForMonth(prefix, session) {
    return findMaxNumericCode(Voucher, "VoucherNumber", {
      filter: { VoucherType: "CR" },
      prefix,
      session,
    });
  }

  async findDetailedById(_id) {
    return await withDetails(
      Voucher.findOne({ _id, VoucherType: "CR" }),
    ).lean();
  }

  async findDetailedByVoucherNumber(VoucherNumber) {
    const number = String(VoucherNumber ?? "").trim();
    if (!number) return null;
    return await withDetails(
      Voucher.findOne({ VoucherNumber: number, VoucherType: "CR" }),
    ).lean();
  }

  async findAll() {
    return await withDetails(
      Voucher.find({ VoucherType: "CR" }).sort({ createdAt: -1 }),
    ).lean();
  }

  listFilter(search) {
    const filter = { VoucherType: "CR" };
    const text = String(search || "").trim();
    if (text) {
      const escaped = text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.VoucherNumber = mongoose.trusted({
        $regex: escaped,
        $options: "i",
      });
    }
    return filter;
  }

  /** Lightweight list rows for /CashReciptVoucherList (no line populate). */
  listQuery(search) {
    return Voucher.find(this.listFilter(search))
      .select("-VoucharData")
      .populate("VoucherMainAccount", accountSelect)
      .populate("createdBy", "firstname lastname username")
      .sort({ createdAt: -1 });
  }

  /** Offset page; page is 1-based. Optional voucher-number search. */
  async findPage({ page = 1, limit = 25, search } = {}) {
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 25));
    const skip = (safePage - 1) * safeLimit;
    const filter = this.listFilter(search);

    const [total, data] = await Promise.all([
      Voucher.countDocuments(filter),
      this.listQuery(search).skip(skip).limit(safeLimit).lean(),
    ]);

    return {
      data,
      total,
      page: safePage,
      limit: safeLimit,
    };
  }
}
