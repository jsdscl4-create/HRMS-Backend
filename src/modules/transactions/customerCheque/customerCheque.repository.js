import mongoose from "mongoose";
import { objectIdIn, toObjectId, toObjectIds } from "../../../utils/objectId.js";
import UserModel from "../../../model/user.model.js";
import Voucher from "../../../model/voucher.model.js";
import { SalesInvoice } from "../saleInvoice/salesInvoice.model.js";
import { CustomerChqReceived } from "./customerCheque.model.js";

const withDetails = (query) =>
  query
    .populate("Customer", "code CutomerName")
    .populate("Store", "code StoreName")
    .populate("Voucher", "VoucherNumber VoucherType VoucherDate status")
    .populate("grouped.Voucher", "VoucherNumber VoucherType VoucherDate status")
    .populate("grouped.Bank", "AccountCode AccountName")
    .populate("createdBy", "firstname lastname username");

export class CustomerChequeRepository {
  /**
   * Resolve SalesInvoice doc by SalesFlowRef OR SalesInvoice number.
   * Storage must always prefer SalesInvoice number.
   */
  async findSalesInvoiceByRefOrNo(refOrNo, session) {
    const key = String(refOrNo ?? "").trim();
    if (!key) return null;
    return (
      (await SalesInvoice.findOne({ SalesFlowRef: key }).session(
        session ?? null,
      )) ||
      (await SalesInvoice.findOne({ SalesInvoice: key }).session(
        session ?? null,
      ))
    );
  }

  async create(data, session) {
    const [created] = await CustomerChqReceived.create([data], { session });
    return created;
  }

  async createMany(docs, session) {
    return await CustomerChqReceived.create(docs, { session, ordered: true });
  }

  async findById(_id, session) {
    return await CustomerChqReceived.findById(_id).session(session ?? null);
  }

  async save(doc, session) {
    return await doc.save({ session });
  }

  async findDetailedById(_id) {
    return await withDetails(CustomerChqReceived.findById(_id)).lean();
  }

  async findDetailedByIds(ids = []) {
    if (!ids.length) return [];
    return await withDetails(
      CustomerChqReceived.find({ _id: objectIdIn(ids) ?? undefined }).sort({ createdAt: -1 }),
    ).lean();
  }

  async findAll() {
    return await withDetails(
      CustomerChqReceived.find({}).sort({ createdAt: -1 }),
    ).lean();
  }

  async findLastCode1(session) {
    const last = await CustomerChqReceived.findOne({}, { Code1: 1 })
      .sort({ _id: -1 })
      .session(session ?? null)
      .lean();
    return last?.Code1;
  }

  async findUserCloseMonths(userId) {
    const user = await UserModel.findById(userId)
      .select("userCloseMonth")
      .lean();
    return user?.userCloseMonth || [];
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

  async createVoucher(data, session) {
    const [created] = await Voucher.create([data], { session });
    return created;
  }
}
