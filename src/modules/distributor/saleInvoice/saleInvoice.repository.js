import mongoose from "mongoose";
import UserModel from "../../../model/user.model.js";
import Voucher from "../../../model/voucher.model.js";
import { notDeleted } from "../../../utils/notDeleted.js";
import { normalizeAdministrativeAccounts } from "../../../utils/administrativeAccounts.js";
import { idOf, objectIdIn, toObjectId } from "../../../utils/objectId.js";
import { Administrative } from "../../setups/accountSetups/administrative/administrative.model.js";
import { ChartOfAccount } from "../../setups/accountSetups/chartOfAccount/chartOfAccount.model.js";
import { Distributor } from "../../setups/distributorSetups/distributor/distributor.model.js";
import { PriceList } from "../../setups/distributorSetups/priceList/priceList.model.js";
import { Sku } from "../../setups/productSetup/sku/sku.model.js";
import { OrderDc } from "../deliveryChallan/deliveryChallan.model.js";
import { DistrbutorInvoice } from "./saleInvoice.model.js";

const toNum = (value) => {
  const n = Number(String(value ?? "").replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
};

/**
 * Legacy price-list rows use `product` / `TO` / `DisPer` / `NetSale` (strings).
 * Canonicalise for Sale Order + Distributor Invoice rate pickup (TPSale).
 */
const normalizePriceListLine = (row = {}) => {
  const productId = idOf(row.Product ?? row.product);
  return {
    ...row,
    Product: productId || row.Product || row.product || null,
    product: productId || row.product || row.Product || null,
    TPSale: toNum(row.TPSale ?? row.TpSale ?? row.tpSale),
    T0: toNum(row.T0 ?? row.TO ?? row.To),
    TO: toNum(row.TO ?? row.T0 ?? row.To),
    ClaimableScheme: toNum(
      row.ClaimableScheme ?? row.ClaimableSpecialTO,
    ),
    UnclaimableScheme: toNum(
      row.UnclaimableScheme ?? row.UnClaimableSpecialTO,
    ),
    Scheme: toNum(row.Scheme ?? row.SpecialTO),
    "Discount%": toNum(row["Discount%"] ?? row.DisPer),
    DisPer: toNum(row.DisPer ?? row["Discount%"]),
    Net: toNum(row.Net ?? row.NetSale),
    NetSale: toNum(row.NetSale ?? row.Net),
    IsSchemeRS: row.IsSchemeRS,
    isSchemeBox: row.isSchemeBox,
    schemeBox: toNum(row.schemeBox),
    onBox: toNum(row.onBox),
    SchemeStartDate: row.SchemeStartDate ?? "",
    SchemeEndDate: row.SchemeEndDate ?? "",
  };
};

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

  /** Lean COA rows for admin account name fallbacks (DSL). */
  async findChartAccountsForAdmin() {
    return ChartOfAccount.find(notDeleted)
      .select("_id AccountName Stage softDelete isActive")
      .lean();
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

    // Legacy docs store PriceList as a plain string id.
    const priceListId = toObjectId(dist.PriceList);
    if (!priceListId) {
      return { distributor: dist, priceList: null };
    }

    const priceList = await PriceList.findOne({
      _id: priceListId,
      softDelete: mongoose.trusted({ $ne: true }),
    }).lean();

    if (!priceList) {
      return { distributor: dist, priceList: null };
    }

    const lines = Array.isArray(priceList.PriceListData)
      ? priceList.PriceListData.map(normalizePriceListLine)
      : [];

    // Optional product meta for labels; never required for TPSale match.
    const productIds = [
      ...new Set(lines.map((row) => idOf(row.Product)).filter(Boolean)),
    ];
    const idFilter = objectIdIn(productIds);
    if (idFilter) {
      const products = await Sku.find({ _id: idFilter })
        .select("code ProductCode ProductName OpeningRate RetailPrice")
        .lean();
      const byId = new Map(products.map((doc) => [String(doc._id), doc]));
      lines.forEach((row) => {
        const meta = byId.get(String(idOf(row.Product)));
        if (meta) {
          row.Product = meta;
          row.product = meta;
        }
      });
    }

    return {
      distributor: dist,
      priceList: { ...priceList, PriceListData: lines },
    };
  }
}
