/**
 * Port of JS-ERP TaxReportPopup merge + GST / further-tax / KG qty rules.
 */

import { resolveVoucherAmount } from "../../../../utils/voucherAmount.js";

export const num = (value) => resolveVoucherAmount(value);

/** Same hardcoded seller as JS-ERP getTaxReport. */
export const DEFAULT_SELLER = {
  ntn: "E235257",
  businessName: "Pearl Dynamic (pvt) ltdPvt Ltd.",
  province: "Sindh",
  address: "Karachi",
};

export const qtyKg = (line, product) => {
  const pcs = num(product?.PcsinBox);
  const gram = num(product?.GRAM);
  const boxes = num(line?.totalBox);
  if (!pcs || !gram || !boxes) return 0;
  return (pcs * boxes * gram) / 1000;
};

/**
 * Build FBR-style tax rows from normalized invoices + product/party maps.
 * @param {Array} invoices - docs with SalesFlowRef, SalesInvoiceDate, Client, SalesData[]
 * @param {Map} products - id → product lean
 * @param {Map} parties - id → { name, ntn, cnic, registered, province, address }
 * @param {object} seller
 */
export const buildTaxRows = (invoices, products, parties, seller = DEFAULT_SELLER) => {
  const groups = new Map();

  for (const invoice of invoices || []) {
    const invoiceRef = String(invoice.SalesFlowRef || "");
    const invoiceDate = String(invoice.SalesInvoiceDate || "");
    const clientId = String(invoice.Client || "");
    const lines = Array.isArray(invoice.SalesData) ? invoice.SalesData : [];

    for (const line of lines) {
      const product = products.get(String(line?.product || ""));
      const hsCode = product?.HSCODE || product?.hsCode || "NO_HSCODE";
      const productDescription = product?.SaleType || "productDescription";
      const key = `${invoiceRef}_${hsCode}_${productDescription}`;

      if (!groups.has(key)) {
        groups.set(key, {
          invoiceRefNo: invoiceRef,
          invoiceDate,
          Client: clientId,
          hsCode,
          productDescription,
          totalCarton: 0,
          TradeOffer: 0,
          totalGst: 0,
          totalAdvanceTax: 0,
          totalValue: 0,
          totalAmount: 0,
          totalQTY: 0,
          valueSalesExcludingST: 0,
        });
      }

      const group = groups.get(key);
      const qty = qtyKg(line, product);
      group.totalCarton += num(line?.totalBox);
      group.totalGst += num(line?.Gst);
      group.totalAdvanceTax += num(line?.AdvanceTax);
      group.totalValue += num(line?.TotalValueExclGst);
      group.totalQTY += qty;
      // Sales: TradeOffer. Distributor (already normalized): TradeOffer ?? discount.
      group.TradeOffer += num(line?.TradeOffer ?? line?.discount);
      group.valueSalesExcludingST += num(line?.TotalValueExclGst);
      group.totalAmount += num(line?.netAmunt ?? line?.netAmount);
    }
  }

  const rows = [];
  let index = 0;

  for (const item of groups.values()) {
    const party = parties.get(String(item.Client)) || {};
    const tradeOffer = num(item.TradeOffer);
    const excl = num(item.valueSalesExcludingST);
    const gst = num(item.totalGst);
    const isThird = item.productDescription === "3rd Schedule Goods";

    const base = isThird ? excl : num(excl - tradeOffer);
    const ratePercent = base ? (gst / base) * 100 : 0;
    const baseValue = ratePercent > 0 ? (gst / ratePercent) * 100 : 0;

    const salesTax = isThird
      ? gst
      : ratePercent > 18
        ? (baseValue * 18) / 100
        : gst;

    const furtherTax = isThird
      ? 0
      : ratePercent > 18
        ? gst - salesTax
        : 0;

    const registered = String(party.registered ?? "") === "1";
    const acctulFurtherTax =
      !isThird && !registered ? (salesTax / 18) * 4 : 0;

    const fixedNotifiedValueOrRetailPrice = isThird ? (gst / 18) * 100 : 0;
    const qty = num(item.totalQTY);
    // Old popup filtered QTY > 0, but many SKUs (esp. distributor) lack GRAM → KG=0.
    // Keep rows that still have sales value / GST so tax invoices are not dropped.
    if (!(qty > 0 || excl > 0 || gst > 0)) continue;

    index += 1;
    rows.push({
      id: index,
      invoiceDate: item.invoiceDate,
      invoiceRefNo: item.invoiceRefNo,
      buyerBusinessName: party.name || "",
      buyerNTNCNIC: party.ntn || party.cnic || "",
      buyerAddress: party.address || party.name || "Karachi",
      buyerProvince: party.province || "Sindh",
      buyerRegistrationType: registered ? "Registered" : "Unregistered",
      sellerBusinessName: seller.businessName,
      sellerNTNCNIC: seller.ntn,
      sellerAddress: seller.address,
      sellerProvince: seller.province,
      productDescription: item.productDescription || "",
      invoiceType: "Sale Invoice",
      saleType: item.productDescription || "",
      HSCODE: item.hsCode,
      QTY: qty,
      uoM: "KG",
      rate: ratePercent,
      valueSalesExcludingST: excl,
      salesTaxApplicable: salesTax,
      fixedNotifiedValueOrRetailPrice,
      discount: tradeOffer,
      extraTax: 0,
      furtherTax,
      acctulFurtherTax,
      difrenceBetweenFurteherTax: furtherTax - acctulFurtherTax,
      fedPayable: 0,
      salesTaxWithheldAtSource: 0,
      sroScheduleNo: 0,
      sroItemSerialNo: 0,
    });
  }

  return rows;
};

export const sumTaxTotals = (rows) => {
  const sum = (field) =>
    (rows || []).reduce((acc, row) => acc + num(row[field]), 0);

  return {
    totalQty: sum("QTY"),
    totalInvoices: (rows || []).length,
    totalValueSales: sum("valueSalesExcludingST"),
    totalSalesTax: sum("salesTaxApplicable"),
    totalFixedValue: sum("fixedNotifiedValueOrRetailPrice"),
    totalDiscount: sum("discount"),
    totalExtraTax: sum("extraTax"),
    totalFurtherTax: sum("furtherTax"),
    totalAcctulFurtherTax: sum("acctulFurtherTax"),
    totalDifrenceBetweenFurteherTax: sum("difrenceBetweenFurteherTax"),
    totalFedPayable: sum("fedPayable"),
    totalWithheldTax: sum("salesTaxWithheldAtSource"),
  };
};
