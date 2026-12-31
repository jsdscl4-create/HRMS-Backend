import mongoose from "mongoose";
import Voucher from "../../../model/voucher.model.js";
import { findMaxNumericCode } from "../../../utils/findMaxCode.js";
import { populateLean } from "../../../utils/safeRef.js";

const accountSelect = "AccountCode AccountName Stage Type";

const detailPopulate = [
  { path: "VoucherMainAccount", select: accountSelect },
  { path: "VoucharData.Account", select: accountSelect },
  { path: "VoucharData.Transporter", select: "code TransporterName OldCode" },
  { path: "VoucharData.Client", select: "code CutomerName" },
  { path: "VoucharData.vendor", select: "code VendorName" },
  {
    path: "VoucharData.store",
    select: "code StoreName Location",
    populate: { path: "Location", select: "code LocationName" },
  },
  { path: "createdBy", select: "firstname lastname username" },
];

const populateDetails = (doc) => populateLean(Voucher, doc, detailPopulate);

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
      returnDocument: 'after',
      session,
    });
  }

  async deleteById(_id, session) {
    return await Voucher.findByIdAndDelete(_id, { session });
  }

  async findLastBpNumberForMonth(prefix, session) {
    return findMaxNumericCode(Voucher, "VoucherNumber", {
      filter: { VoucherType: "BP" },
      prefix,
      session,
    });
  }

  async findDetailedById(_id) {
    const doc = await Voucher.findOne({ _id, VoucherType: "BP" }).lean();
    return populateDetails(doc);
  }

  async findDetailedByVoucherNumber(VoucherNumber) {
    const number = String(VoucherNumber ?? "").trim();
    if (!number) return null;
    const doc = await Voucher.findOne({
      VoucherNumber: number,
      VoucherType: "BP",
    }).lean();
    return populateDetails(doc);
  }

  async findAll() {
    const docs = await Voucher.find({ VoucherType: "BP" })
      .sort({ createdAt: -1 })
      .lean();
    return populateDetails(docs);
  }

  listFilter(search) {
    const filter = { VoucherType: "BP" };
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

  /** Lightweight list rows for /BankPaymentVoucherList (no line populate). */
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
