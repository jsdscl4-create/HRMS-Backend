import { salesDumpCodeLength } from "../../../../constants/SalesDump.constants.js";
import {
  salesDumpMarketingFlag,
  salesDumpMarketingPercent,
  salesDumpWithCostBlankTotals,
  salesDumpWithCostColumns,
  salesDumpWithCostFileName,
  salesDumpWithCostSheetName,
  salesDumpWithCostTotalKeys,
} from "../../../../constants/SalesDumpWithCost.constants.js";
import { asNum } from "../../../../utils/number.js";
import {
  runSalesDumpExport,
  runSalesDumpQuery,
  salesDumpLookupsService,
} from "../salesDump/salesDump.service.js";
import { getAverageRates } from "./salesDumpWithCost.rates.js";

const text = (value) => String(value ?? "").trim();

/** Purchase discount % of a product; the first field that is set wins, junk counts as 0. */
const discountPercentOf = (product) => {
  const raw =
    product.PurchaseDiscountPer ??
    product.DiscountPercentage ??
    product.DiscountPersentage;
  const percent = Number(raw);
  return Number.isFinite(percent) ? percent : 0;
};

const costOf = (carton, rate, percent) => {
  const gross = carton * rate;
  return gross - (gross / 100) * percent;
};

const brandOf = (masters, product) =>
  masters.brands.get(text(product?.mastercode).slice(0, salesDumpCodeLength.brand));

/** Looked up in the FULL brand master, never in the user's brand filter. */
const chargesMarketing = (brand) =>
  text(brand?.MarketingExpence ?? brand?.MarketingExpense).toLowerCase() ===
  salesDumpMarketingFlag;

const marketingOf = (brand, gross) =>
  chargesMarketing(brand) ? (gross / 100) * salesDumpMarketingPercent : 0;

/** Plugs the cost / scheme / marketing columns into the Sales Dump engine. */
const variant = {
  totalKeys: salesDumpWithCostTotalKeys,
  blankTotals: salesDumpWithCostBlankTotals,
  writer: {
    columns: salesDumpWithCostColumns,
    fileName: salesDumpWithCostFileName,
    sheetName: salesDumpWithCostSheetName,
  },

  async prepare(spec, filters) {
    const table = await getAverageRates({
      endDate: filters.endDate,
      storeIds: spec.storeIds ?? filters.storeIds,
    });
    return { table };
  },

  meta: ({ table }) => ({
    costAvailable: table.available,
    costFinancialYear: table.financialYear,
  }),

  /** Raw (unrounded) extra figures of one line. */
  extra({ line, product, brand, cost }) {
    const rate = cost.table.rate(text(line.Product), text(line.Store));
    const discountPercent = discountPercentOf(product);
    return {
      claimedScheme: asNum(line.ClaimableSpecialTO),
      unclaimedScheme: asNum(line.UnClaimableSpecialTO),
      avgRate: rate,
      discountPercent,
      cost: costOf(asNum(line.carton), rate, discountPercent),
      marketingExpense: marketingOf(brand, asNum(line.GrossAmount)),
    };
  },

  /**
   * Cost and marketing are linear in carton / gross, so summing the per
   * product+store groups equals summing every line (no rounding per line).
   */
  totals({ sums, byProduct, masters, cost }) {
    let totalCost = 0;
    let totalMarketing = 0;
    for (const entry of byProduct || []) {
      const productId = text(entry._id?.p);
      const product = masters.products.get(productId) || {};
      const rate = cost.table.rate(productId, text(entry._id?.s));
      totalCost += costOf(
        asNum(entry.carton),
        rate,
        discountPercentOf(product),
      );
      totalMarketing += marketingOf(brandOf(masters, product), asNum(entry.gross));
    }
    return {
      claimedScheme: asNum(sums?.claimedScheme),
      unclaimedScheme: asNum(sums?.unclaimedScheme),
      cost: totalCost,
      marketingExpense: totalMarketing,
    };
  },
};

export const salesDumpWithCostQueryService = (filters, user) =>
  runSalesDumpQuery(filters, user, variant);

export const salesDumpWithCostExportService = (filters, user, res) =>
  runSalesDumpExport(filters, user, res, variant);

export const salesDumpWithCostLookupsService = salesDumpLookupsService;
