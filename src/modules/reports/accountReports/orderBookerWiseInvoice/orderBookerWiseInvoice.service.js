import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { money } from "../../../../utils/number.js";
import { rowMatchesReportStores } from "../../../../utils/reportScope.js";
import {
  assertClientInUserCity,
  clientAllowedInUserCity,
  clientIdSetForUserCity,
} from "../../../../utils/userCityScope.js";
import {
  OrderBookerWiseInvoiceRepository,
  asNumOf,
  textOf,
} from "./orderBookerWiseInvoice.repository.js";

const repo = new OrderBookerWiseInvoiceRepository();

const dayBefore = (day) => {
  const [y, m, d] = String(day).split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  date.setUTCDate(date.getUTCDate() - 1);
  const yy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(date.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
};

const asClientRows = (value) => {
  if (Array.isArray(value)) return value;
  if (value && typeof value === "object") return Object.values(value);
  return [];
};

const buildClientLedgers = (clients, rows) => {
  const clientIds = clients.map((c) => String(c._id));
  const nameById = new Map(
    clients.map((c) => [
      String(c._id),
      textOf(c.DistrbutorName) ||
        textOf(c.CutomerName) ||
        textOf(c.CustomerName) ||
        textOf(c.DistrbutorSystemCode) ||
        textOf(c.SalesFlowRef) ||
        String(c._id),
    ]),
  );

  return clientIds
    .map((clientId) => {
      const accountRows = rows.filter(
        (row) => String(row.Client || "") === clientId,
      );

      // FE old: merge same VoucherNumber within client (sum Debit/Credit)
      const byVoucher = new Map();
      for (const row of accountRows) {
        const key =
          String(row.Type || "") === "Voucher"
            ? `V:${String(row.VoucherNumber || "")}`
            : `B:${String(row.VoucherNumber || "")}:${String(row.lineIndex ?? "")}:${String(row.Narration || "")}:${asNumOf(row.Debit)}:${asNumOf(row.Credit)}`;
        if (!byVoucher.has(key)) {
          byVoucher.set(key, {
            ...row,
            Debit: asNumOf(row.Debit),
            Credit: asNumOf(row.Credit),
          });
          continue;
        }
        const current = byVoucher.get(key);
        current.Debit = money(current.Debit + asNumOf(row.Debit));
        current.Credit = money(current.Credit + asNumOf(row.Credit));
      }
      const merged = [...byVoucher.values()];

      const openingDebit = money(
        merged
          .filter(
            (row) =>
              row.Type === "VoucherBefore" || row.Type === "OpeningBalance",
          )
          .reduce((sum, row) => sum + asNumOf(row.Debit), 0),
      );
      const openingCredit = money(
        merged
          .filter(
            (row) =>
              row.Type === "VoucherBefore" || row.Type === "OpeningBalance",
          )
          .reduce((sum, row) => sum + asNumOf(row.Credit), 0),
      );
      let balance = money(openingDebit - openingCredit);
      const openingBalance = balance;

      const transactions = merged
        .filter((row) => row.Type === "Voucher")
        .sort(
          (a, b) =>
            String(a.VoucherDate || "").localeCompare(
              String(b.VoucherDate || ""),
            ) ||
            String(a.VoucherNumber || "").localeCompare(
              String(b.VoucherNumber || ""),
            ),
        )
        .map((row) => {
          const debit = money(row.Debit);
          const credit = money(row.Credit);
          balance = money(balance + debit - credit);
          return {
            id: textOf(row.id),
            date: textOf(row.VoucherDate),
            voucherNumber: textOf(row.VoucherNumber),
            status: row.status,
            narration: textOf(row.Narration),
            ref: textOf(row.Ref),
            chq: textOf(row.Chq),
            store: textOf(row.store) || "0",
            debit,
            credit,
            balance,
          };
        });

      const totalDebit = money(
        transactions.reduce((sum, row) => sum + row.debit, 0),
      );
      const totalCredit = money(
        transactions.reduce((sum, row) => sum + row.credit, 0),
      );

      return {
        clientId,
        clientName: nameById.get(clientId) || clientId,
        openingBalance,
        totalDebit,
        totalCredit,
        closingBalance: balance,
        transactions,
      };
    })
    .filter(
      (ledger) =>
        ledger.openingBalance !== 0 ||
        ledger.transactions.length > 0 ||
        ledger.totalDebit !== 0 ||
        ledger.totalCredit !== 0,
    );
};

const loadLedgerRows = async (clientIds, startDate, endDate) => {
  if (!clientIds.length) return [];
  const before = dayBefore(startDate);
  const opening = await repo.findOpeningForStart(startDate);
  const periodStart = opening?.DateStart || "1970-01-01";
  const idSet = new Set(clientIds.map(String));

  const openingRows = asClientRows(opening?.ClientData)
    .map((item) => {
      const clientId = String(item.Client || "");
      return {
        Account: String(item.Account || ""),
        Debit: asNumOf(item.Debit),
        Credit: asNumOf(item.Credit),
        Client: clientId,
        store: item.store || item.Store || "0",
        Type: "VoucherBefore",
        VoucherNumber: "OPENING",
        Narration: "Opening Balance",
        VoucherDate: opening?.DateStart || startDate,
        lineIndex: 0,
      };
    })
    .filter((row) => idSet.has(row.Client) && (row.Debit || row.Credit));

  const [periodLines, beforeLines] = await Promise.all([
    repo.findVoucherLines({
      from: startDate,
      to: endDate,
      clientIds,
      lineType: "Voucher",
    }),
    repo.findVoucherLines({
      from: periodStart,
      to: before,
      clientIds,
      lineType: "VoucherBefore",
    }),
  ]);

  return openingRows
    .concat(beforeLines || [])
    .concat(periodLines || [])
    .map((row) => ({
      ...row,
      Client: String(row.Client || ""),
      Debit: asNumOf(row.Debit),
      Credit: asNumOf(row.Credit),
    }));
};

const shapeInvoice = (invoice, lookups) => {
  const clientId = String(invoice.Distrbutor || "");
  const storeId = String(invoice.Store || "");
  const client = lookups.clientById.get(clientId);
  const store = lookups.storeById.get(storeId);
  const lines = (invoice.InvoiceData || []).map((line, index) => {
    const productId = String(line.product || "");
    const product = lookups.productById.get(productId);
    return {
      index: index + 1,
      productId,
      productCode: textOf(product?.code),
      productName: textOf(product?.ProductName) || productId,
      carton: asNumOf(line.carton),
      box: asNumOf(line.box ?? line.BOX ?? line.totalBox),
      totalBox: asNumOf(line.totalBox ?? line.box ?? line.BOX),
      rate: asNumOf(line.Rate),
      amount: asNumOf(line.Amount ?? line.GrossAmount),
      discount: asNumOf(line.discount),
      gst: asNumOf(line.Gst),
      specialTo: asNumOf(line.SpecialTO ?? line.specialdiscount),
      netAmount: asNumOf(
        line.netAmunt ?? line.netAmount ?? line.ValuewithGst ?? line.Amount,
      ),
    };
  });

  return {
    id: String(invoice._id || ""),
    invoiceCode: textOf(invoice.DitributorInvoiceCode),
    invoiceDate: textOf(invoice.InvoiceDate),
    clientId,
    clientKind: "distributor",
    clientName:
      textOf(client?.DistrbutorName) ||
      textOf(client?.DistrbutorSystemCode) ||
      clientId,
    clientCode:
      textOf(client?.DistrbutorSystemCode) || textOf(client?.OldCode),
    storeId,
    storeName: textOf(store?.StoreName) || storeId,
    dcNumber: textOf(invoice.DcNumber),
    biltyNumber: textOf(invoice.BiltyNumber),
    remarks: textOf(invoice.Remarks),
    postStatus: textOf(invoice.PostStatus),
    totalAmount: asNumOf(invoice.TotalAmount),
    remaining: asNumOf(invoice.Remaining),
    receivedAmount: asNumOf(invoice.RecivedAmount),
    advance: asNumOf(invoice.Advance),
    lessAdvanceDis: textOf(invoice.LessAdvanceDis),
    addAmount: textOf(invoice.AddAmount),
    lessAmount: textOf(invoice.LessAmount),
    lines,
  };
};

const salesLineDiscount = (line) =>
  asNumOf(line.diBspass) +
  asNumOf(line.RToffer) +
  asNumOf(line.WToffer) +
  asNumOf(line.RpDrive) +
  asNumOf(line.WHOLESALEDEAL) +
  asNumOf(line.RTWholeSale) +
  asNumOf(line.SubDisTPromotion) +
  asNumOf(line.TradeOffer) +
  asNumOf(line.HOTZONEDRIVE) +
  asNumOf(line.SPECIALDISCOUNT);

const shapeSalesInvoice = (invoice, lookups) => {
  const clientId = String(invoice.Client || "");
  const storeId = String(invoice.Store || "");
  const client = lookups.clientById.get(clientId);
  const store = lookups.storeById.get(storeId);
  const lines = (invoice.SalesData || []).map((line, index) => {
    const productId = String(line.product || "");
    const product = lookups.productById.get(productId);
    const totalBox = asNumOf(line.totalBox ?? line.box);
    const amount = asNumOf(line.TotalValueExclGst);
    return {
      index: index + 1,
      productId,
      productCode: textOf(product?.code),
      productName: textOf(product?.ProductName) || productId,
      carton: asNumOf(line.carton),
      box: asNumOf(line.totalBox ?? line.box),
      totalBox,
      rate: totalBox > 0 ? amount / totalBox : amount,
      amount,
      discount: salesLineDiscount(line),
      gst: asNumOf(line.Gst),
      specialTo: asNumOf(line.SPECIALDISCOUNT),
      netAmount: asNumOf(line.netAmunt ?? line.ValueAfterDis ?? amount),
    };
  });

  return {
    id: String(invoice._id || ""),
    invoiceCode: textOf(invoice.SalesFlowRef) || textOf(invoice.SalesInvoice),
    invoiceDate: textOf(invoice.SalesInvoiceDate).slice(0, 10),
    clientId,
    clientKind: "customer",
    clientName:
      textOf(client?.CutomerName) ||
      textOf(client?.CustomerName) ||
      textOf(client?.SalesFlowRef) ||
      clientId,
    clientCode: textOf(client?.SalesFlowRef) || textOf(client?.code),
    storeId,
    storeName: textOf(store?.StoreName) || storeId,
    dcNumber: "",
    biltyNumber: "",
    remarks: textOf(invoice.Remarks),
    postStatus: invoice.PostStatus,
    totalAmount: asNumOf(invoice.TotalAmount),
    remaining: asNumOf(invoice.RemainingAmount),
    receivedAmount: asNumOf(invoice.RecivedAmount),
    advance: 0,
    lessAdvanceDis: "",
    addAmount: "",
    lessAmount: "",
    lines,
  };
};

export const orderBookerWiseInvoiceService = async (body = {}, user) => {
  const {
    startDate,
    endDate,
    wise = "OrderBooker",
    clientId = "",
    orderBookerId = "",
    printedBy = "",
  } = body;

  if (!startDate || !endDate) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.orderBookerWiseInvoiceDatesRequired,
    );
  }

  let clients = [];
  let booker = null;
  let selectedClient = null;
  let customerBooker = false;

  if (wise === "Client") {
    selectedClient = await repo.findDistributor(clientId);
    if (!selectedClient) {
      throw new AppError(
        HTTP_STATUS.NOT_FOUND,
        labels.orderBookerWiseInvoiceClientNotFound,
      );
    }
    await assertClientInUserCity(selectedClient, user);
    clients = [selectedClient];
  } else {
    booker = await repo.findBooker(orderBookerId);
    if (!booker) {
      throw new AppError(
        HTTP_STATUS.NOT_FOUND,
        labels.orderBookerWiseInvoiceBookerNotFound,
      );
    }
    if (booker.bookerKind === "customer") {
      customerBooker = true;
      const customerIds = await repo.findCustomerIdsBySalesBooker(orderBookerId);
      clients = await repo.findCustomersByIds(customerIds);
    } else {
      clients = await repo.findDistributorsByBooker(orderBookerId);
    }
  }

  const cityClientIds = await clientIdSetForUserCity(user);
  clients = clients.filter((client) =>
    clientAllowedInUserCity(client?._id, cityClientIds),
  );

  const clientIds = clients.map((c) => String(c._id));
  const [rawInvoices, ledgerRows] = await Promise.all([
    customerBooker
      ? repo.findSalesInvoices({
          startDate,
          endDate,
          orderBookerId,
          customerIds: clientIds,
        })
      : repo.findInvoices({ startDate, endDate, distributorIds: clientIds }),
    loadLedgerRows(clientIds, startDate, endDate),
  ]);

  const invoicesWithRemarks = (
    customerBooker
      ? rawInvoices
      : await repo.withOrderRemarks(rawInvoices)
  ).filter((invoice) => rowMatchesReportStores(invoice.Store, body));

  const productIds = new Set();
  const storeIds = new Set();
  for (const invoice of invoicesWithRemarks) {
    if (invoice.Store) storeIds.add(String(invoice.Store));
    for (const line of invoice.InvoiceData || invoice.SalesData || []) {
      if (line.product) productIds.add(String(line.product));
    }
  }

  const [stores, products] = await Promise.all([
    repo.findStoresByIds([...storeIds]),
    repo.findProductsByIds([...productIds]),
  ]);

  const lookups = {
    clientById: new Map(clients.map((c) => [String(c._id), c])),
    storeById: new Map(stores.map((s) => [String(s._id), s])),
    productById: new Map(products.map((p) => [String(p._id), p])),
  };

  const invoices = invoicesWithRemarks.map((invoice) =>
    customerBooker
      ? shapeSalesInvoice(invoice, lookups)
      : shapeInvoice(invoice, lookups),
  );
  const clientLedgers = buildClientLedgers(clients, ledgerRows);

  return {
    meta: {
      startDate,
      endDate,
      wise,
      orderBookerId: wise === "OrderBooker" ? orderBookerId : "",
      orderBookerName: textOf(booker?.OrderBookerName),
      clientId: wise === "Client" ? clientId : "",
      clientName: textOf(selectedClient?.DistrbutorName),
      printedBy,
      reportTitle: labels.orderBookerWiseInvoice,
      companyName: labels.companyName || "Pearl Dynamic",
      generatedAt: new Date().toISOString(),
    },
    invoices,
    clients: clientLedgers,
    ledgerRows,
    summary: {
      invoiceCount: invoices.length,
      clientCount: clientLedgers.length,
      invoiceAmount: money(
        invoices.reduce((sum, row) => sum + asNumOf(row.totalAmount), 0),
      ),
      totalOpening: money(
        clientLedgers.reduce(
          (sum, row) => sum + asNumOf(row.openingBalance),
          0,
        ),
      ),
      totalDebit: money(
        clientLedgers.reduce((sum, row) => sum + asNumOf(row.totalDebit), 0),
      ),
      totalCredit: money(
        clientLedgers.reduce((sum, row) => sum + asNumOf(row.totalCredit), 0),
      ),
      totalClosing: money(
        clientLedgers.reduce(
          (sum, row) => sum + asNumOf(row.closingBalance),
          0,
        ),
      ),
    },
  };
};
