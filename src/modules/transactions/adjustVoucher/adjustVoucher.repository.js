import mongoose from "mongoose";
import UserModel from "../../../model/user.model.js";
import Voucher from "../../../model/voucher.model.js";
import { DistrbutorInvoice } from "../../distributor/saleInvoice/saleInvoice.model.js";
import { InvoiceOpening } from "../../setups/openings/invoiceOpening/invoiceOpening.model.js";
import { findMaxNumericCode } from "../../../utils/findMaxCode.js";
import { loadPartyAdvanceLines } from "../../../utils/knockoff.js";
import { toObjectId } from "../../../utils/objectId.js";
import { populateLean } from "../../../utils/safeRef.js";
import { SalesInvoice } from "../saleInvoice/salesInvoice.model.js";
import { PaymentReceived } from "../paymentReceived/paymentReceived.model.js";

const voucherDetailPopulate = [
  { path: "VoucherMainAccount", select: "AccountCode AccountName Stage Type" },
  { path: "VoucharData.Account", select: "AccountCode AccountName Stage Type" },
  { path: "VoucharData.Client", select: "code CutomerName" },
  { path: "VoucharData.store", select: "code StoreName" },
  { path: "createdBy", select: "firstname lastname username" },
];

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
    const doc = await Voucher.findById(_id).lean();
    return populateLean(Voucher, doc, voucherDetailPopulate);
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
      returnDocument: 'after',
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
      { returnDocument: 'after', session },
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
    return findMaxNumericCode(Voucher, "VoucherNumber", {
      filter: { VoucherType: "JV" },
      prefix,
      session,
    });
  }

  async createVoucher(data, session) {
    const [created] = await Voucher.create([data], { session });
    return created;
  }

  /**
   * Advance knockoff lines — Credit-only unused Advance (same as credit check).
   */
  async findAdvanceVoucherLinesByClient(clientId) {
    return loadPartyAdvanceLines(clientId);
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
