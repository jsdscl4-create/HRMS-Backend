import UserModel from "../../../model/user.model.js";
import Voucher from "../../../model/voucher.model.js";
import { findMaxNumericCode } from "../../../utils/findMaxCode.js";
import { populateLean } from "../../../utils/safeRef.js";

const accountSelect = "AccountCode AccountName Stage Type";
const storeSelect = "code StoreName Location";
const clientSelect = "code CutomerName";
const distributorSelect = "DistrbutorSystemCode DistrbutorName";
const vendorSelect = "code VendorName";
const transporterSelect = "code TransporterName OldCode";

const detailPopulate = [
  { path: "VoucharData.Account", select: accountSelect },
  { path: "VoucharData.Client", select: clientSelect },
  { path: "VoucharData.Distrbutor", select: distributorSelect },
  { path: "VoucharData.Transporter", select: transporterSelect },
  { path: "VoucharData.vendor", select: vendorSelect },
  {
    path: "VoucharData.store",
    select: storeSelect,
    populate: { path: "Location", select: "code LocationName" },
  },
  { path: "createdBy", select: "firstname lastname username" },
];

const populateDetails = (doc) => populateLean(Voucher, doc, detailPopulate);

export class JournalVoucherRepository {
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
    const jv = await Voucher.findOne({ _id, VoucherType: "JV" }).lean();
    if (jv) return populateDetails(jv);
    const doc = await Voucher.findById(_id).lean();
    return populateDetails(doc);
  }

  async findDetailedByVoucherNumber(VoucherNumber) {
    const number = String(VoucherNumber ?? "").trim();
    if (!number) return null;
    const jv = await Voucher.findOne({
      VoucherNumber: number,
      VoucherType: "JV",
    }).lean();
    if (jv) return populateDetails(jv);
    // Cost / other types opened from GL by voucher number (e.g. RSO000101)
    const doc = await Voucher.findOne({ VoucherNumber: number }).lean();
    return populateDetails(doc);
  }

  async findAll() {
    const docs = await Voucher.find({ VoucherType: "JV" })
      .sort({ createdAt: -1 })
      .lean();
    return populateDetails(docs);
  }
}
