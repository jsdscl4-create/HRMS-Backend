import { labels } from "../../../../labels/index.js";
import { money } from "../../../../utils/number.js";
import { idOf } from "../../../../utils/objectId.js";
import { DailySalesReportRepository } from "./dailySalesReport.repository.js";

const repo = new DailySalesReportRepository();

const sumMoney = (rows, key) => {
  let total = 0;
  for (let i = 0; i < rows.length; i++) total += rows[i][key] || 0;
  return money(total);
};

export const dailySalesReportService = async (body = {}) => {
  const { startDate, endDate, stores, orderBooker } = body;

  const meta = {
    companyName: "Pearl Dynamics",
    reportTitle: labels.dailySalesReport || "Daily Sales Report",
    generatedAt: new Date().toISOString(),
    startDate,
    endDate,
    stores: stores || [],
    orderBooker: orderBooker || "all",
  };

  const rawRows = await repo.findRows({
    startDate,
    endDate,
    stores,
    orderBooker,
  });

  if (!rawRows.length) {
    return {
      hasData: false,
      message: "No daily sales data found for the selected filters.",
      meta,
      rows: [],
      totals: {
        billAmount: 0,
        chequeAmount: 0,
        cashAmount: 0,
        shortage: 0,
        credit: 0,
        lineCount: 0,
      },
      loadformSummary: {
        cash: 0,
        shortage: 0,
        credit: 0,
        chequeCollected: 0,
      },
      salesSummary: {
        grossAmount: 0,
        creditSale: 0,
        chequeSale: 0,
        cashCollected: 0,
        shortage: 0,
      },
    };
  }

  await repo.attachLookups(rawRows);

  const rows = rawRows
    .sort(
      (a, b) =>
        String(a.date).localeCompare(String(b.date)) ||
        String(a.invoice).localeCompare(String(b.invoice)),
    )
    .map((row, index) => ({
      index: index + 1,
      invoice: row.invoice,
      salesFlowRef: row.salesFlowRef,
      date: row.date,
      customerCode: row.customerCode,
      customerName: row.customerName,
      department: row.department,
      storeCode: row.storeCode,
      orderBookerId: idOf(row.orderBookerId),
      orderBookerName: row.orderBookerName,
      orderBookerCode: row.orderBookerCode,
      billAmount: money(row.billAmount),
      chequeNo: row.chequeNo || "",
      chequeAmount: money(row.chequeAmount),
      cashAmount: money(row.cashAmount),
      shortage: money(row.shortage),
      credit: money(row.credit),
    }));

  const totals = {
    billAmount: sumMoney(rows, "billAmount"),
    chequeAmount: sumMoney(rows, "chequeAmount"),
    cashAmount: sumMoney(rows, "cashAmount"),
    shortage: sumMoney(rows, "shortage"),
    credit: sumMoney(rows, "credit"),
    lineCount: rows.length,
  };

  const loadformSummary = {
    cash: totals.cashAmount,
    shortage: totals.shortage,
    credit: totals.credit,
    chequeCollected: totals.chequeAmount,
  };

  const salesSummary = {
    grossAmount: totals.billAmount,
    creditSale: totals.credit,
    chequeSale: totals.chequeAmount,
    cashCollected: totals.cashAmount,
    shortage: totals.shortage,
  };

  return {
    hasData: true,
    meta,
    rows,
    totals,
    loadformSummary,
    salesSummary,
  };
};
