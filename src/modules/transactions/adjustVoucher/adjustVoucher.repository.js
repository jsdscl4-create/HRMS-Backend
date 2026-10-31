import mongoose from "mongoose";
import UserModel from "../../../model/user.model.js";
import Voucher from "../../../model/voucher.model.js";
import { DistrbutorInvoice } from "../../distributor/saleInvoice/saleInvoice.model.js";
import { InvoiceOpening } from "../../setups/openings/invoiceOpening/invoiceOpening.model.js";
import { toObjectId } from "../../../utils/objectId.js";
import { SalesInvoice } from "../saleInvoice/salesInvoice.model.js";
import { PaymentReceived } from "../paymentReceived/paymentReceived.model.js";

const withVoucherDetails = (query) =>
  query
    .populate("VoucherMainAccount", "AccountCode AccountName Stage Type")
    .populate("VoucharData.Account", "AccountCode AccountName Stage Type")
    .populate("VoucharData.Client", "code CutomerName")
    .populate("VoucharData.store", "code StoreName")
    .populate("createdBy", "firstname");

/** Party id may be stored as ObjectId or string (customer / distributor). */
const partyIdVariants = (partyId) => {
  const hex = String(partyId || "").trim();
  const oid = toObjectId(hex);
  const refs = [];
  if (oid) refs.push(oid);
  if (hex) refs.push(hex);
  return refs;
};

export class AdjustVoucherRepository {
  async findUserCloseMonths(userId) {
    const user = await UserModel.findById(userId)
      .select("userCloseMonth")
      .lean();
    return user?.userCloseMonth || [];
  }

  async findVoucherByNumber(voucherNumber, session) {
    return await Voucher.findOne({ VoucherNumber: voucherNumber }).session(
      session ?? null,
    );
  }

  async saveVoucher(voucher, session) {
    return await voucher.save({ session });
  }

  async findDetailedVoucherById(_id) {
    return await withVoucherDetails(Voucher.findById(_id)).lean();
  }

  async findSalesInvoiceByNumber(invoiceNumber, session) {
    return await SalesInvoice.findOne({
      $or: [
        { SalesInvoice: invoiceNumber },
        { SalesFlowRef: invoiceNumber },
      ],
    }).session(session ?? null);
  }

  async updateSalesInvoice(_id, data, session) {
    return await SalesInvoice.findByIdAndUpdate(_id, data, {
      new: true,
      session,
    });
  }

  async findOpeningByInvoiceNumber(invoiceNumber, session) {
    return await InvoiceOpening.findOne({
      softDelete: mongoose.trusted({ $ne: true }),
      "InvoiceData.Invoice": invoiceNumber,
    }).session(session ?? null);
  }

  async updateOpeningById(_id, invoiceData, session) {
    return await InvoiceOpening.findByIdAndUpdate(
      _id,
      { InvoiceData: invoiceData },
      { new: true, session },
    );
  }

  async findPaymentReceivedByVoucher(voucherId, session) {
    return await PaymentReceived.findOne({ Voucher: voucherId }).session(
      session ?? null,
    );
  }

  async savePaymentReceived(doc, session) {
    return await doc.save({ session });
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

  async createVoucher(data, session) {
    const [created] = await Voucher.create([data], { session });
    return created;
  }

  /**
   * Advance knockoff lines only — unwind + filter in Mongo so we don't
   * pull every voucher/line for the client into Node.
   */
  async findAdvanceVoucherLinesByClient(clientId) {
    const refs = partyIdVariants(clientId);
    if (!refs.length) return [];

    const partyMatch = {
      $or: [
        { "VoucharData.Client": { $in: refs } },
        { "VoucharData.Distrbutor": { $in: refs } },
        { "VoucharData.distributor": { $in: refs } },
      ],
    };

    return Voucher.aggregate([
      { $match: partyMatch },
      { $unwind: { path: "$VoucharData", includeArrayIndex: "lineIndex" } },
      {
        $match: {
          "VoucharData.ClientRef2": { $regex: /advance/i },
          ...partyMatch,
        },
      },
      {
        $addFields: {
          _credit: { $ifNull: ["$VoucharData.Credit", 0] },
          _debit: { $ifNull: ["$VoucharData.Debit", 0] },
          _used: { $ifNull: ["$VoucharData.Remain", 0] },
        },
      },
      {
        $addFields: {
          _lineAmt: {
            $cond: [{ $gt: ["$_credit", 0] }, "$_credit", "$_debit"],
          },
        },
      },
      {
        $match: {
          $expr: { $gt: [{ $subtract: ["$_lineAmt", "$_used"] }, 0] },
        },
      },
      {
        $project: {
          _id: 0,
          voucherNumber: "$VoucherNumber",
          voucherType: "$VoucherType",
          entryId: {
            $ifNull: ["$VoucharData.id", { $add: ["$lineIndex", 1] }],
          },
          available: { $subtract: ["$_lineAmt", "$_used"] },
        },
      },
      { $sort: { voucherNumber: -1 } },
    ]);
  }

  async findOpenSalesInvoicesByClient(clientId) {
    const oid = toObjectId(clientId);
    if (!oid) return [];
    // Client must be ObjectId only — $in:[oid, string] / operators cast poorly on mongoose 9.
    return SalesInvoice.find({
      Client: oid,
      PostStatus: true,
    })
      .select(
        "SalesInvoice SalesFlowRef TotalAmount RecivedAmount RemainingAmount Client PostStatus",
      )
      .sort({ createdAt: -1 })
      .lean();
  }

  async findOpenDistributorInvoicesByClient(clientId) {
    const oid = toObjectId(clientId);
    if (!oid) return [];
    // Remaining $gt cast-breaks on mongoose 9 — filter remaining in memory.
    const docs = await DistrbutorInvoice.find({
      Distrbutor: oid,
      PostStatus: "Posted",
    })
      .select(
        "DitributorInvoiceCode DcNumber TotalAmount RecivedAmount Remaining Distrbutor PostStatus InvoiceDate",
      )
      .sort({ createdAt: -1 })
      .lean();
    return docs.filter((doc) => (Number(doc?.Remaining) || 0) > 0);
  }

  async findOpenOpeningInvoicesByClient(clientId) {
    const oid = toObjectId(clientId);
    if (!oid) return [];
    return InvoiceOpening.find({
      softDelete: mongoose.trusted({ $ne: true }),
      "InvoiceData.Client": oid,
    })
      .select("InvoiceData")
      .lean();
  }
}
