import mongoose from "mongoose";
import UserModel from "../../../model/user.model.js";
import Voucher from "../../../model/voucher.model.js";
import { InvoiceOpening } from "../../setups/openings/invoiceOpening/invoiceOpening.model.js";
import { SalesInvoice } from "../saleInvoice/salesInvoice.model.js";
import { PaymentReceived } from "../paymentReceived/paymentReceived.model.js";

const withVoucherDetails = (query) =>
  query
    .populate("VoucherMainAccount", "AccountCode AccountName Stage Type")
    .populate("VoucharData.Account", "AccountCode AccountName Stage Type")
    .populate("VoucharData.Client", "code CutomerName")
    .populate("VoucharData.store", "code StoreName")
    .populate("createdBy", "firstname");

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

  async findAdvanceVouchersByClient(clientId) {
    return await withVoucherDetails(
      Voucher.find({
        "VoucharData.Client": clientId,
      }).sort({ createdAt: -1 }),
    ).lean();
  }

  async findOpenSalesInvoicesByClient(clientId) {
    return await SalesInvoice.find({
      Client: clientId,
      PostStatus: true,
    })
      .select(
        "SalesInvoice SalesFlowRef TotalAmount RecivedAmount RemainingAmount Client PostStatus",
      )
      .sort({ createdAt: -1 })
      .lean();
  }

  async findOpenOpeningInvoicesByClient(clientId) {
    return await InvoiceOpening.find({
      softDelete: mongoose.trusted({ $ne: true }),
      "InvoiceData.Client": clientId,
    })
      .select("InvoiceData")
      .lean();
  }
}
