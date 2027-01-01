import mongoose from "mongoose";
import UserModel from "../../../model/user.model.js";
import Voucher from "../../../model/voucher.model.js";
import { notDeleted } from "../../../utils/notDeleted.js";
import { normalizeAdministrativeAccounts } from "../../../utils/administrativeAccounts.js";
import { idOf, objectIdIn, toObjectId, toObjectIds } from "../../../utils/objectId.js";
import { Administrative } from "../../setups/accountSetups/administrative/administrative.model.js";
import { ChartOfAccount } from "../../setups/accountSetups/chartOfAccount/chartOfAccount.model.js";
import { ClientOpening } from "../../setups/openings/clientOpening/clientOpening.model.js";
import { Distributor } from "../../setups/distributorSetups/distributor/distributor.model.js";
import { PriceList } from "../../setups/distributorSetups/priceList/priceList.model.js";
import { Sku } from "../../setups/productSetup/sku/sku.model.js";
import { OrderDc } from "../deliveryChallan/deliveryChallan.model.js";
import "../../setups/userSetups/location/location.model.js";
import { findMaxNumericCode } from "../../../utils/findMaxCode.js";
import { distributorRefFilter } from "../../../utils/userCityScope.js";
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
    ClaimableScheme:
      row.ClaimableScheme ?? row.ClaimableSpecialTO ?? null,
    UnclaimableScheme:
      row.UnclaimableScheme ?? row.UnClaimableSpecialTO ?? null,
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
    .populate({
      path: "Store",
      select: "code StoreName Location",
      populate: { path: "Location", select: "code LocationName" },
    })
    .populate("Location", "code LocationName")
    .populate(
      "InvoiceData.product",
      "code ProductCode ProductName OpeningRate RetailPrice",
    )
    .populate("InvoiceData.Store", "code StoreName")
    .populate("createdBy", "firstname lastname username");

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
    return findMaxNumericCode(DistrbutorInvoice, "DitributorInvoiceCode", {
      session,
    });
  }

  async findDcByCode(dcCode, session) {
    return await OrderDc.findOne({ DCCode: dcCode }).session(session ?? null);
  }

  /** Selected DC location for voucher display on invoices saved before Location was stored. */
  async findDcLocationByCode(dcCode) {
    const code = String(dcCode ?? "").trim();
    if (!code) return null;
    const dc = await OrderDc.findOne({ DCCode: code })
      .select("Location")
      .populate("Location", "code LocationName")
      .lean();
    return dc?.Location || null;
  }

  async findDcBiltyNumberByCode(dcCode) {
    const code = String(dcCode ?? "").trim();
    if (!code) return "";
    const dc = await OrderDc.findOne({ DCCode: code })
      .select("BiltyNumber")
      .lean();
    return String(dc?.BiltyNumber || "").trim();
  }

  /** Sale order numbers stored on each DC line, keyed by DC code. */
  async findSaleOrderNumbersByDcCodes(dcCodes = []) {
    const codes = [
      ...new Set(
        (Array.isArray(dcCodes) ? dcCodes : [])
          .map((value) => String(value ?? "").trim())
          .filter(Boolean),
      ),
    ];
    const byDc = new Map();
    if (!codes.length) return byDc;
    const rows = await OrderDc.find({ DCCode: mongoose.trusted({ $in: codes }) })
      .select("DCCode DCData.Order")
      .lean();
    for (const dc of rows) {
      const orders = [
        ...new Set(
          (dc.DCData || [])
            .map((row) => String(row?.Order || "").trim())
            .filter(Boolean),
        ),
      ];
      byDc.set(String(dc.DCCode), orders);
    }
    return byDc;
  }

  async findDcBiltyNumbersByDcCodes(dcCodes = []) {
    const codes = [
      ...new Set(
        (Array.isArray(dcCodes) ? dcCodes : [])
          .map((value) => String(value ?? "").trim())
          .filter(Boolean),
      ),
    ];
    const byDc = new Map();
    if (!codes.length) return byDc;
    const rows = await OrderDc.find({ DCCode: mongoose.trusted({ $in: codes }) })
      .select("DCCode BiltyNumber")
      .lean();
    for (const dc of rows) {
      byDc.set(String(dc.DCCode), String(dc?.BiltyNumber || "").trim());
    }
    return byDc;
  }

  async updateDcStatusByCode(dcCode, PostStatus, session) {
    return await OrderDc.findOneAndUpdate(
      { DCCode: dcCode },
      { $set: { PostStatus } },
      { returnDocument: 'after', session },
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

  async findById(_id, session) {
    const objectId = toObjectId(_id);
    if (!objectId) return null;
    return await DistrbutorInvoice.findById(objectId)
      .session(session ?? null)
      .lean();
  }

  async deleteById(_id, session) {
    const objectId = toObjectId(_id);
    if (!objectId) return null;
    return await DistrbutorInvoice.findByIdAndDelete(objectId)
      .session(session ?? null)
      .lean();
  }

  async deleteVoucherByNumber(VoucherNumber, session) {
    const number = String(VoucherNumber || "").trim();
    if (!number) return null;
    return await Voucher.findOneAndDelete({ VoucherNumber: number }).session(
      session ?? null,
    );
  }

  async findDetailedById(_id) {
    const objectId = toObjectId(_id);
    if (!objectId) return null;
    return await withDetails(DistrbutorInvoice.findById(objectId)).lean();
  }

  async findByInvoiceCode(invoiceCode) {
    const code = String(invoiceCode ?? "").trim();
    if (!code) return null;
    return await DistrbutorInvoice.findOne({
      $or: mongoose.trusted([
        { DitributorInvoiceCode: code },
        { VoucherRef: code },
        { VoucherRef: `DSL${code}` },
      ]),
    })
      .select("_id")
      .lean();
  }

  async findAll(distributorIds) {
    return await withDetails(
      DistrbutorInvoice.find(distributorRefFilter(distributorIds)).sort({
        DitributorInvoiceCode: -1,
      }),
    ).lean();
  }

  /** Lean invoice refs for voucher pickers — no product populate. */
  async findByDistributors(distributorIds = []) {
    const strings = [
      ...new Set(
        (Array.isArray(distributorIds) ? distributorIds : [])
          .map((value) => String(value ?? "").trim())
          .filter(Boolean),
      ),
    ];
    if (!strings.length) return [];
    const ids = toObjectIds(strings);
    // Legacy rows store Distrbutor as a string; schema cast would miss those.
    const match = [{ Distrbutor: { $in: strings } }];
    if (ids.length) {
      match.push({ Distrbutor: { $in: ids } });
    }
    return await DistrbutorInvoice.collection
      .find({ $or: match })
      .project({
        DitributorInvoiceCode: 1,
        DcNumber: 1,
        Remaining: 1,
        RecivedAmount: 1,
        TotalAmount: 1,
        InvoiceDate: 1,
        Store: 1,
        Distrbutor: 1,
        PostStatus: 1,
      })
      .sort({ InvoiceDate: -1, createdAt: -1 })
      .toArray();
  }

  listFilter(search, distributorIds) {
    const filter = { ...distributorRefFilter(distributorIds) };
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
  listQuery(search, distributorIds) {
    return DistrbutorInvoice.find(this.listFilter(search, distributorIds))
      .select(
        "InvoiceDate DitributorInvoiceCode DcNumber Store Distrbutor PostStatus InvoiceData createdAt",
      )
      .populate(
        "Distrbutor",
        "DistrbutorSystemCode DistrbutorName City CreditLimit CreditDays PriceList",
      )
      .populate("Store", "code StoreName")
      .populate("createdBy", "firstname lastname username")
      .sort({ DitributorInvoiceCode: -1 });
  }

  /** Offset page; page is 1-based. Optional search. */
  async findPage({ page = 1, limit = 25, search, distributorIds } = {}) {
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 25));
    const skip = (safePage - 1) * safeLimit;
    const filter = this.listFilter(search, distributorIds);

    const [total, data] = await Promise.all([
      DistrbutorInvoice.countDocuments(filter),
      this.listQuery(search, distributorIds).skip(skip).limit(safeLimit).lean(),
    ]);

    return {
      data,
      total,
      page: safePage,
      limit: safeLimit,
    };
  }

  async findLedgerByDistributor(distributorId) {
    const distId = String(distributorId || "").trim();
    const oid = toObjectId(distId);
    const partyRefs = [];
    if (oid) partyRefs.push(oid);
    if (distId) partyRefs.push(distId);

    // Match Client Ledger: party on VoucharData.Client (ObjectId or string).
    // Also include Distrbutor/distributor for DSL invoice vouchers.
    const partyFilter = partyRefs.length
      ? {
          $or: [
            { "VoucharData.Client": { $in: partyRefs } },
            { "VoucharData.Distrbutor": { $in: partyRefs } },
            { "VoucharData.distributor": { $in: partyRefs } },
          ],
        }
      : null;

    // Client Ledger report does not filter status — legacy vouchers may omit it.
    const vouchers = partyFilter
      ? await Voucher.find(partyFilter)
          .select(
            "VoucherType VoucherNumber VoucherDate Ref Remarks VoucharData status",
          )
          .sort({ VoucherDate: 1, createdAt: 1 })
          .lean()
      : [];

    const entries = [];
    let totalDebit = 0;
    let totalCredit = 0;

    for (const voucher of vouchers) {
      for (const line of voucher.VoucharData || []) {
        const partyId = String(
          idOf(line?.Client) ||
            idOf(line?.Distrbutor) ||
            idOf(line?.distributor) ||
            "",
        );
        if (!partyId || partyId !== distId) continue;

        const debit = Number(line.Debit) || 0;
        const credit = Number(line.Credit) || 0;
        if (!debit && !credit) continue;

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
          balance: debit - credit,
        });
      }
    }

    // Include Client Opening (same source as Client Ledger report).
    // Without this, parties with only opening (e.g. -990) show balance 0.
    let openingDebit = 0;
    let openingCredit = 0;
    const today = new Date();
    const todayStr = [
      today.getFullYear(),
      String(today.getMonth() + 1).padStart(2, "0"),
      String(today.getDate()).padStart(2, "0"),
    ].join("-");

    const openingDoc =
      (await ClientOpening.findOne({
        ...notDeleted,
        DateStart: mongoose.trusted({ $lte: todayStr }),
        DateEnd: mongoose.trusted({ $gte: todayStr }),
      })
        .sort({ DateStart: -1 })
        .lean()) ||
      (await ClientOpening.findOne({
        ...notDeleted,
        DateStart: mongoose.trusted({ $lte: todayStr }),
      })
        .sort({ DateStart: -1 })
        .lean());

    if (openingDoc?.ClientData?.length) {
      for (const line of openingDoc.ClientData) {
        const lineClient = String(idOf(line?.Client) || "");
        if (lineClient !== distId) continue;
        openingDebit += Number(line.Debit) || 0;
        openingCredit += Number(line.Credit) || 0;
      }
    }

    const totalBalance =
      openingDebit - openingCredit + totalDebit - totalCredit;

    return {
      entries,
      totalDebit: openingDebit + totalDebit,
      totalCredit: openingCredit + totalCredit,
      openingDebit,
      openingCredit,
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
