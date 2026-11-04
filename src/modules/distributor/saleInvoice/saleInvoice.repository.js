import mongoose from "mongoose";
import UserModel from "../../../model/user.model.js";
import Voucher from "../../../model/voucher.model.js";
import { normalizeAdministrativeAccounts } from "../../../utils/administrativeAccounts.js";
import { Administrative } from "../../setups/accountSetups/administrative/administrative.model.js";
import { Distributor } from "../../setups/distributorSetups/distributor/distributor.model.js";
import { PriceList } from "../../setups/distributorSetups/priceList/priceList.model.js";
import { OrderDc } from "../deliveryChallan/deliveryChallan.model.js";
import { DistrbutorInvoice } from "./saleInvoice.model.js";

const withDetails = (query) =>
  query
    .populate(
      "Distrbutor",
      "DistrbutorSystemCode DistrbutorName City CreditLimit CreditDays PriceList",
    )
    .populate("Store", "code StoreName")
    .populate(
      "InvoiceData.product",
      "code ProductCode ProductName OpeningRate RetailPrice",
    )
    .populate("InvoiceData.Store", "code StoreName")
    .populate("createdBy", "firstname");

export class DistributorSaleInvoiceRepository {
  async findDistributorById(_id) {
    return await Distributor.findById(_id).lean();
  }

  async findUserCloseMonths(userId) {
    const user = await UserModel.findById(userId)
      .select("userCloseMonth")
      .lean();
    return user?.userCloseMonth || [];
  }

  async findAdministrative() {
    // Raw collection read keeps legacy Client/Vendor fields Mongoose schema strips.
    const raw = await Administrative.collection.findOne({});
    return normalizeAdministrativeAccounts(raw);
  }

  async findLastInvoiceCode(session) {
    const last = await DistrbutorInvoice.findOne(
      {},
      { DitributorInvoiceCode: 1 },
    )
      .sort({ DitributorInvoiceCode: -1 })
      .session(session ?? null)
      .lean();
    return last?.DitributorInvoiceCode;
  }

  async findDcByCode(dcCode, session) {
    return await OrderDc.findOne({ DCCode: dcCode }).session(session ?? null);
  }

  async updateDcStatusByCode(dcCode, PostStatus, session) {
    return await OrderDc.findOneAndUpdate(
      { DCCode: dcCode },
      { $set: { PostStatus } },
      { new: true, session },
    ).lean();
  }

  async create(data, session) {
    const [created] = await DistrbutorInvoice.create([data], { session });
    return created;
  }

  async createVoucher(data, session) {
    const [created] = await Voucher.create([data], { session });
    return created;
  }

  async findDetailedById(_id) {
    return await withDetails(DistrbutorInvoice.findById(_id)).lean();
  }

  async findAll() {
    return await withDetails(
      DistrbutorInvoice.find({}).sort({ createdAt: -1 }),
    ).lean();
  }

  listFilter(search) {
    const filter = {};
    const text = String(search || "").trim();
    if (text) {
      const escaped = text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = () =>
        mongoose.trusted({
          $regex: escaped,
          $options: "i",
        });
      filter.$or = [
        { DitributorInvoiceCode: regex() },
        { DcNumber: regex() },
      ];
    }
    return filter;
  }

  /** Lightweight list rows (InvoiceData kept for length; no product populate). */
  listQuery(search) {
    return DistrbutorInvoice.find(this.listFilter(search))
      .select(
        "InvoiceDate DitributorInvoiceCode DcNumber Store Distrbutor PostStatus InvoiceData createdAt",
      )
      .populate(
        "Distrbutor",
        "DistrbutorSystemCode DistrbutorName City CreditLimit CreditDays PriceList",
      )
      .populate("Store", "code StoreName")
      .populate("createdBy", "firstname")
      .sort({ createdAt: -1 });
  }

  /** Offset page; page is 1-based. Optional search. */
  async findPage({ page = 1, limit = 25, search } = {}) {
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 25));
    const skip = (safePage - 1) * safeLimit;
    const filter = this.listFilter(search);

    const [total, data] = await Promise.all([
      DistrbutorInvoice.countDocuments(filter),
      this.listQuery(search).skip(skip).limit(safeLimit).lean(),
    ]);

    return {
      data,
      total,
      page: safePage,
      limit: safeLimit,
    };
  }

  async findLedgerByDistributor(distributorId) {
    const distId = String(distributorId);
    const vouchers = await Voucher.find({
      status: true,
      $or: [
        { "VoucharData.Client": distributorId },
        { "VoucharData.Distrbutor": distributorId },
        { "VoucharData.distributor": distributorId },
      ],
    })
      .select(
        "VoucherType VoucherNumber VoucherDate Ref Remarks VoucharData status",
      )
      .sort({ VoucherDate: 1, createdAt: 1 })
      .lean();

    const entries = [];
    let totalDebit = 0;
    let totalCredit = 0;

    for (const voucher of vouchers) {
      for (const line of voucher.VoucharData || []) {
        const partyId = String(
          line?.Client || line?.Distrbutor || line?.distributor || "",
        );
        if (partyId !== distId) continue;

        const debit = Number(line.Debit) || 0;
        const credit = Number(line.Credit) || 0;
        totalDebit += debit;
        totalCredit += credit;

        entries.push({
          voucherId: voucher._id,
          VoucherType: voucher.VoucherType,
          VoucherNumber: voucher.VoucherNumber,
          VoucherDate: voucher.VoucherDate,
          Ref: voucher.Ref || line.Ref || "",
          Narration: line.Narration || voucher.Remarks || "",
          Account: line.Account,
          Debit: debit,
          Credit: credit,
          // line balance: Debit - Credit (negative allowed)
          balance: debit - credit,
        });
      }
    }

    // totalBalance = sum(Debit) - sum(Credit); minus me bhi ho sakta hai
    const totalBalance = totalDebit - totalCredit;

    return {
      entries,
      totalDebit,
      totalCredit,
      totalBalance,
      entryCount: entries.length,
    };
  }

  async findPriceListByDistributor(distributorId) {
    const dist = await Distributor.findById(distributorId)
      .select("DistrbutorSystemCode DistrbutorName PriceList")
      .lean();
    if (!dist) return { distributor: null, priceList: null };

    if (!dist.PriceList) {
      return { distributor: dist, priceList: null };
    }

    const priceList = await PriceList.findOne({
      _id: dist.PriceList,
      softDelete: mongoose.trusted({ $ne: true }),
    })
      .populate(
        "PriceListData.Product",
        "code ProductCode ProductName OpeningRate RetailPrice",
      )
      .lean();

    return { distributor: dist, priceList };
  }
}
